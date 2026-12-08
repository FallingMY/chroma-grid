package main

import (
	"bufio"
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

	_ "golang.org/x/image/webp"
)

// NativeExportTask describes a single disk-to-disk 3D LUT grading and encoding job.
type NativeExportTask struct {
	SourcePath    string `json:"sourcePath"`
	OutputName    string `json:"outputName"`
	Format        string `json:"format"`        // "auto" | "png" | "jpeg" | "webp"
	Quality       int    `json:"quality"`       // 70..100
	HasAlpha      bool   `json:"hasAlpha"`
	LutSize       int    `json:"lutSize"`       // 33
	LutDataBase64 string `json:"lutDataBase64"` // little-endian Float32Array bytes (size^3 * 3 * 4 bytes)
}

// NativeBatchExportRequest configures a concurrent native batch export run.
type NativeBatchExportRequest struct {
	OutputDir string             `json:"outputDir"`
	Tasks     []NativeExportTask `json:"tasks"`
}

// NativeExportItemResult reports per-file outcome for a native batch export job.
type NativeExportItemResult struct {
	OutputName string `json:"outputName"`
	OutputPath string `json:"outputPath"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	Error      string `json:"error,omitempty"`
}

// NativeBatchExportResult aggregates outcomes across all tasks in deterministic order.
type NativeBatchExportResult struct {
	ExportedCount int                      `json:"exportedCount"`
	FailedCount   int                      `json:"failedCount"`
	OutputDir     string                   `json:"outputDir"`
	Items         []NativeExportItemResult `json:"items"`
}

func exportBatchNative(req NativeBatchExportRequest) (NativeBatchExportResult, error) {
	outputDir := strings.TrimSpace(req.OutputDir)
	if outputDir == "" {
		return NativeBatchExportResult{}, fmt.Errorf("export output directory is empty")
	}
	outputDir = filepath.Clean(outputDir)
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return NativeBatchExportResult{}, fmt.Errorf("ensure output directory %s: %w", outputDir, err)
	}

	taskCount := len(req.Tasks)
	result := NativeBatchExportResult{
		OutputDir: outputDir,
		Items:     make([]NativeExportItemResult, taskCount),
	}
	if taskCount == 0 {
		return result, nil
	}

	workers := runtime.NumCPU()
	if workers < 2 {
		workers = 2
	}
	if workers > 8 {
		workers = 8
	}
	if workers > taskCount {
		workers = taskCount
	}

	jobs := make(chan int, taskCount)
	for i := 0; i < taskCount; i++ {
		jobs <- i
	}
	close(jobs)

	var wg sync.WaitGroup
	wg.Add(workers)
	for w := 0; w < workers; w++ {
		go func() {
			defer wg.Done()
			for idx := range jobs {
				result.Items[idx] = processNativeExportTask(outputDir, req.Tasks[idx])
			}
		}()
	}
	wg.Wait()

	for _, item := range result.Items {
		if item.Error == "" {
			result.ExportedCount++
		} else {
			result.FailedCount++
		}
	}

	return result, nil
}

func processNativeExportTask(outputDir string, task NativeExportTask) NativeExportItemResult {
	cleanName := filepath.Base(strings.TrimSpace(task.OutputName))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		return NativeExportItemResult{
			OutputName: task.OutputName,
			Error:      fmt.Sprintf("invalid output filename: %q", task.OutputName),
		}
	}

	sourcePath := strings.TrimSpace(task.SourcePath)
	if sourcePath == "" {
		return NativeExportItemResult{
			OutputName: cleanName,
			Error:      "source path is empty",
		}
	}

	lut, err := decodeLut3DBase64(task.LutSize, task.LutDataBase64)
	if err != nil {
		return NativeExportItemResult{
			OutputName: cleanName,
			Error:      err.Error(),
		}
	}

	rawBytes, err := os.ReadFile(filepath.Clean(sourcePath))
	if err != nil {
		return NativeExportItemResult{
			OutputName: cleanName,
			Error:      fmt.Sprintf("read source image: %v", err),
		}
	}

	decodedImg, srcFormat, err := image.Decode(bytes.NewReader(rawBytes))
	if err != nil {
		return NativeExportItemResult{
			OutputName: cleanName,
			Error:      fmt.Sprintf("decode source image: %v", err),
		}
	}

	nrgba := toStraightNRGBA(decodedImg)
	if srcFormat == "jpeg" {
		if orientation := readJPEGExifOrientation(rawBytes); orientation >= 2 && orientation <= 8 {
			nrgba = applyExifOrientation(nrgba, orientation)
		}
	}

	applyLut3DToNRGBA(nrgba, task.LutSize, lut)

	encFormat, finalName := resolveOutputFormatAndName(task.Format, task.HasAlpha, cleanName, srcFormat)
	outputPath := filepath.Join(outputDir, finalName)

	if err := encodeImageToFile(outputPath, nrgba, encFormat, task.Quality); err != nil {
		return NativeExportItemResult{
			OutputName: finalName,
			OutputPath: outputPath,
			Width:      nrgba.Bounds().Dx(),
			Height:     nrgba.Bounds().Dy(),
			Error:      err.Error(),
		}
	}

	return NativeExportItemResult{
		OutputName: finalName,
		OutputPath: outputPath,
		Width:      nrgba.Bounds().Dx(),
		Height:     nrgba.Bounds().Dy(),
	}
}

// decodeLut3DBase64 decodes a little-endian Float32Array base64 payload into []float32,
// validating that its length matches lutSize^3 * 3 floats.
func decodeLut3DBase64(lutSize int, b64 string) ([]float32, error) {
	if lutSize < 2 || lutSize > 129 {
		return nil, fmt.Errorf("invalid LUT size: %d", lutSize)
	}
	expectedFloats := lutSize * lutSize * lutSize * 3
	expectedBytes := expectedFloats * 4

	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(b64))
	if err != nil {
		return nil, fmt.Errorf("decode LUT base64: %w", err)
	}
	if len(raw) != expectedBytes {
		return nil, fmt.Errorf("LUT byte length mismatch: got %d, want %d for size %d", len(raw), expectedBytes, lutSize)
	}

	lut := make([]float32, expectedFloats)
	for i := 0; i < expectedFloats; i++ {
		bits := binary.LittleEndian.Uint32(raw[i*4 : i*4+4])
		lut[i] = math.Float32frombits(bits)
	}
	return lut, nil
}

// toStraightNRGBA converts any decoded image.Image into a freshly allocated
// straight-alpha *image.NRGBA normalized to bounds (0, 0)-(w, h).
func toStraightNRGBA(src image.Image) *image.NRGBA {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dst := image.NewNRGBA(image.Rect(0, 0, w, h))
	if w <= 0 || h <= 0 {
		return dst
	}

	switch img := src.(type) {
	case *image.NRGBA:
		rowBytes := w * 4
		for y := 0; y < h; y++ {
			sOff := img.PixOffset(b.Min.X, b.Min.Y+y)
			dOff := y * dst.Stride
			copy(dst.Pix[dOff:dOff+rowBytes], img.Pix[sOff:sOff+rowBytes])
		}
		return dst

	case *image.RGBA:
		for y := 0; y < h; y++ {
			sRow := img.PixOffset(b.Min.X, b.Min.Y+y)
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				si := sRow + x*4
				di := dRow + x*4
				a := img.Pix[si+3]
				if a == 0 {
					dst.Pix[di] = 0
					dst.Pix[di+1] = 0
					dst.Pix[di+2] = 0
					dst.Pix[di+3] = 0
				} else if a == 255 {
					dst.Pix[di] = img.Pix[si]
					dst.Pix[di+1] = img.Pix[si+1]
					dst.Pix[di+2] = img.Pix[si+2]
					dst.Pix[di+3] = 255
				} else {
					a32 := uint32(a)
					half := a32 / 2
					r := (uint32(img.Pix[si])*255 + half) / a32
					g := (uint32(img.Pix[si+1])*255 + half) / a32
					bl := (uint32(img.Pix[si+2])*255 + half) / a32
					if r > 255 {
						r = 255
					}
					if g > 255 {
						g = 255
					}
					if bl > 255 {
						bl = 255
					}
					dst.Pix[di] = uint8(r)
					dst.Pix[di+1] = uint8(g)
					dst.Pix[di+2] = uint8(bl)
					dst.Pix[di+3] = a
				}
			}
		}
		return dst

	case *image.YCbCr:
		for y := 0; y < h; y++ {
			sy := b.Min.Y + y
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				sx := b.Min.X + x
				yi := img.YOffset(sx, sy)
				ci := img.COffset(sx, sy)
				r, g, bl := color.YCbCrToRGB(img.Y[yi], img.Cb[ci], img.Cr[ci])
				di := dRow + x*4
				dst.Pix[di] = r
				dst.Pix[di+1] = g
				dst.Pix[di+2] = bl
				dst.Pix[di+3] = 255
			}
		}
		return dst

	case *image.NYCbCrA:
		for y := 0; y < h; y++ {
			sy := b.Min.Y + y
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				sx := b.Min.X + x
				yi := img.YOffset(sx, sy)
				ci := img.COffset(sx, sy)
				ai := img.AOffset(sx, sy)
				r, g, bl := color.YCbCrToRGB(img.Y[yi], img.Cb[ci], img.Cr[ci])
				di := dRow + x*4
				dst.Pix[di] = r
				dst.Pix[di+1] = g
				dst.Pix[di+2] = bl
				dst.Pix[di+3] = img.A[ai]
			}
		}
		return dst

	case *image.Gray:
		for y := 0; y < h; y++ {
			sRow := img.PixOffset(b.Min.X, b.Min.Y+y)
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				v := img.Pix[sRow+x]
				di := dRow + x*4
				dst.Pix[di] = v
				dst.Pix[di+1] = v
				dst.Pix[di+2] = v
				dst.Pix[di+3] = 255
			}
		}
		return dst

	case *image.Paletted:
		pal := make([]color.NRGBA, len(img.Palette))
		for i, c := range img.Palette {
			pal[i] = color.NRGBAModel.Convert(c).(color.NRGBA)
		}
		for y := 0; y < h; y++ {
			sRow := img.PixOffset(b.Min.X, b.Min.Y+y)
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				c := pal[img.Pix[sRow+x]]
				di := dRow + x*4
				dst.Pix[di] = c.R
				dst.Pix[di+1] = c.G
				dst.Pix[di+2] = c.B
				dst.Pix[di+3] = c.A
			}
		}
		return dst

	default:
		for y := 0; y < h; y++ {
			sy := b.Min.Y + y
			dRow := y * dst.Stride
			for x := 0; x < w; x++ {
				c := color.NRGBAModel.Convert(src.At(b.Min.X+x, sy)).(color.NRGBA)
				di := dRow + x*4
				dst.Pix[di] = c.R
				dst.Pix[di+1] = c.G
				dst.Pix[di+2] = c.B
				dst.Pix[di+3] = c.A
			}
		}
		return dst
	}
}

// applyLut3DToNRGBA applies an R-fastest Float32 3D LUT in place using exact trilinear
// interpolation matching src/core/color/lut3d.ts. Alpha bytes (pix[i+3]) are never modified.
func applyLut3DToNRGBA(img *image.NRGBA, lutSize int, lut []float32) {
	if img == nil || lutSize < 2 || len(lut) < lutSize*lutSize*lutSize*3 {
		return
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= 0 || h <= 0 {
		return
	}

	maxIdx := lutSize - 1
	strideG := lutSize * 3
	strideB := lutSize * strideG
	inv255 := 1.0 / 255.0

	var r0Off, r1Off [256]int
	var g0Off, g1Off [256]int
	var b0Off, b1Off [256]int
	var frac [256]float64

	for v := 0; v < 256; v++ {
		f := (float64(v) * inv255) * float64(maxIdx)
		i0 := int(math.Floor(f))
		if i0 > maxIdx {
			i0 = maxIdx
		}
		i1 := i0
		if i0 < maxIdx {
			i1 = i0 + 1
		}
		frac[v] = f - float64(i0)
		r0Off[v] = i0 * 3
		r1Off[v] = i1 * 3
		g0Off[v] = i0 * strideG
		g1Off[v] = i1 * strideG
		b0Off[v] = i0 * strideB
		b1Off[v] = i1 * strideB
	}

	pix := img.Pix
	for y := 0; y < h; y++ {
		rowStart := y * img.Stride
		for x := 0; x < w; x++ {
			off := rowStart + x*4
			rv := pix[off]
			gv := pix[off+1]
			bv := pix[off+2]

			dr := frac[rv]
			dg := frac[gv]
			db := frac[bv]

			rb0 := b0Off[bv]
			rb1 := b1Off[bv]
			rg0 := g0Off[gv]
			rg1 := g1Off[gv]
			rr0 := r0Off[rv]
			rr1 := r1Off[rv]

			i000 := rb0 + rg0 + rr0
			i100 := rb0 + rg0 + rr1
			i010 := rb0 + rg1 + rr0
			i110 := rb0 + rg1 + rr1
			i001 := rb1 + rg0 + rr0
			i101 := rb1 + rg0 + rr1
			i011 := rb1 + rg1 + rr0
			i111 := rb1 + rg1 + rr1

			for ch := 0; ch < 3; ch++ {
				v000 := float64(lut[i000+ch])
				v100 := float64(lut[i100+ch])
				v010 := float64(lut[i010+ch])
				v110 := float64(lut[i110+ch])
				v001 := float64(lut[i001+ch])
				v101 := float64(lut[i101+ch])
				v011 := float64(lut[i011+ch])
				v111 := float64(lut[i111+ch])

				c00 := v000 + dr*(v100-v000)
				c10 := v010 + dr*(v110-v010)
				c01 := v001 + dr*(v101-v001)
				c11 := v011 + dr*(v111-v011)

				c0 := c00 + dg*(c10-c00)
				c1 := c01 + dg*(c11-c01)

				val := clamp01(c0 + db*(c1-c0))
				pix[off+ch] = uint8(math.Round(val * 255.0))
			}
			// pix[off+3] (Alpha) is intentionally untouched byte-for-byte.
		}
	}
}

func clamp01(v float64) float64 {
	if v <= 0 {
		return 0
	}
	if v >= 1 {
		return 1
	}
	return v
}

// readJPEGExifOrientation parses a JPEG APP1 Exif header in pure Go and returns the
// EXIF Orientation tag (1..8). Returns 1 if absent or malformed.
func readJPEGExifOrientation(data []byte) int {
	if len(data) < 4 || data[0] != 0xFF || data[1] != 0xD8 {
		return 1
	}
	pos := 2
	for pos < len(data) {
		if data[pos] != 0xFF {
			return 1
		}
		for pos < len(data) && data[pos] == 0xFF {
			pos++
		}
		if pos >= len(data) {
			return 1
		}
		marker := data[pos]
		pos++

		// Stop at Start of Scan (0xDA) or End of Image (0xD9).
		if marker == 0xDA || marker == 0xD9 {
			return 1
		}
		// Standalone markers without a length payload.
		if marker == 0x01 || (marker >= 0xD0 && marker <= 0xD7) {
			continue
		}

		if pos+2 > len(data) {
			return 1
		}
		segLen := int(binary.BigEndian.Uint16(data[pos : pos+2]))
		if segLen < 2 || pos+segLen > len(data) {
			return 1
		}

		if marker == 0xE1 {
			seg := data[pos+2 : pos+segLen]
			if orient := parseExifOrientationTag(seg); orient >= 1 && orient <= 8 {
				return orient
			}
		}

		pos += segLen
	}
	return 1
}

func parseExifOrientationTag(app1 []byte) int {
	if len(app1) < 14 || string(app1[:6]) != "Exif\x00\x00" {
		return 0
	}
	tiff := app1[6:]
	var bo binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		bo = binary.LittleEndian
	case "MM":
		bo = binary.BigEndian
	default:
		return 0
	}
	if bo.Uint16(tiff[2:4]) != 0x002A {
		return 0
	}
	ifd0Offset := int(bo.Uint32(tiff[4:8]))
	if ifd0Offset < 8 || ifd0Offset+2 > len(tiff) {
		return 0
	}
	numEntries := int(bo.Uint16(tiff[ifd0Offset : ifd0Offset+2]))
	for i := 0; i < numEntries; i++ {
		entryOff := ifd0Offset + 2 + i*12
		if entryOff+12 > len(tiff) {
			break
		}
		tag := bo.Uint16(tiff[entryOff : entryOff+2])
		if tag == 0x0112 {
			fieldType := bo.Uint16(tiff[entryOff+2 : entryOff+4])
			count := bo.Uint32(tiff[entryOff+4 : entryOff+8])
			if fieldType == 3 && count >= 1 {
				val := int(bo.Uint16(tiff[entryOff+8 : entryOff+10]))
				if val >= 1 && val <= 8 {
					return val
				}
			}
			return 0
		}
	}
	return 0
}

// applyExifOrientation applies lossless pixel flip/transpose/rotation on *image.NRGBA
// for EXIF orientations 2..8.
func applyExifOrientation(src *image.NRGBA, orientation int) *image.NRGBA {
	if src == nil || orientation <= 1 || orientation > 8 {
		return src
	}
	w := src.Bounds().Dx()
	h := src.Bounds().Dy()
	if w <= 0 || h <= 0 {
		return src
	}

	var dstW, dstH int
	if orientation >= 5 {
		dstW, dstH = h, w
	} else {
		dstW, dstH = w, h
	}
	dst := image.NewNRGBA(image.Rect(0, 0, dstW, dstH))

	for y := 0; y < dstH; y++ {
		dRow := y * dst.Stride
		for x := 0; x < dstW; x++ {
			var sx, sy int
			switch orientation {
			case 2: // Flip horizontal
				sx, sy = w-1-x, y
			case 3: // Rotate 180
				sx, sy = w-1-x, h-1-y
			case 4: // Flip vertical
				sx, sy = x, h-1-y
			case 5: // Transpose
				sx, sy = y, x
			case 6: // Rotate 90 CW
				sx, sy = y, h-1-x
			case 7: // Transverse
				sx, sy = w-1-y, h-1-x
			case 8: // Rotate 270 CW (90 CCW)
				sx, sy = w-1-y, x
			}
			si := sy*src.Stride + sx*4
			di := dRow + x*4
			copy(dst.Pix[di:di+4], src.Pix[si:si+4])
		}
	}
	return dst
}

func resolveOutputFormatAndName(format string, hasAlpha bool, cleanName, srcFormat string) (string, string) {
	fmtLower := strings.ToLower(strings.TrimSpace(format))
	ext := filepath.Ext(cleanName)
	extLower := strings.ToLower(ext)

	switch fmtLower {
	case "png":
		if extLower == "" {
			return "png", cleanName + ".png"
		}
		return "png", cleanName

	case "webp":
		// Pure-Go stdlib has no WebP encoder; fall back cleanly to lossless PNG.
		if extLower == ".webp" {
			return "png", strings.TrimSuffix(cleanName, ext) + ".png"
		}
		if extLower == "" {
			return "png", cleanName + ".png"
		}
		return "png", cleanName

	case "jpeg", "jpg":
		if extLower == "" {
			return "jpeg", cleanName + ".jpg"
		}
		return "jpeg", cleanName

	default: // "auto" or empty
		if hasAlpha || extLower == ".png" {
			if extLower == ".webp" {
				return "png", strings.TrimSuffix(cleanName, ext) + ".png"
			}
			if extLower == "" {
				return "png", cleanName + ".png"
			}
			return "png", cleanName
		}
		if extLower == ".jpg" || extLower == ".jpeg" {
			return "jpeg", cleanName
		}
		if extLower == ".webp" {
			return "png", strings.TrimSuffix(cleanName, ext) + ".png"
		}
		if srcFormat == "jpeg" {
			if extLower == "" {
				return "jpeg", cleanName + ".jpg"
			}
			return "jpeg", cleanName
		}
		if extLower == "" {
			return "png", cleanName + ".png"
		}
		return "png", cleanName
	}
}

func encodeImageToFile(outputPath string, img *image.NRGBA, format string, quality int) error {
	f, err := os.Create(outputPath)
	if err != nil {
		return fmt.Errorf("create output file %s: %w", outputPath, err)
	}
	bw := bufio.NewWriterSize(f, 64*1024)

	var encErr error
	switch format {
	case "jpeg":
		q := quality
		if q <= 0 {
			q = 92
		} else if q > 100 {
			q = 100
		}
		encErr = jpeg.Encode(bw, img, &jpeg.Options{Quality: q})
	default:
		enc := png.Encoder{CompressionLevel: png.DefaultCompression}
		encErr = enc.Encode(bw, img)
	}

	flushErr := bw.Flush()
	closeErr := f.Close()

	if encErr != nil {
		return fmt.Errorf("encode %s (%s): %w", format, outputPath, encErr)
	}
	if flushErr != nil {
		return fmt.Errorf("flush %s: %w", outputPath, flushErr)
	}
	if closeErr != nil {
		return fmt.Errorf("close %s: %w", outputPath, closeErr)
	}
	return nil
}
