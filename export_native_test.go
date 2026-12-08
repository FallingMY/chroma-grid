package main

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"testing"
)

func buildIdentityLut3D(size int) []float32 {
	lut := make([]float32, size*size*size*3)
	invMax := 1.0 / float64(size-1)
	idx := 0
	for b := 0; b < size; b++ {
		bs := float32(float64(b) * invMax)
		for g := 0; g < size; g++ {
			gs := float32(float64(g) * invMax)
			for r := 0; r < size; r++ {
				rs := float32(float64(r) * invMax)
				lut[idx] = rs
				lut[idx+1] = gs
				lut[idx+2] = bs
				idx += 3
			}
		}
	}
	return lut
}

func buildSwapRBLut3D(size int) []float32 {
	lut := make([]float32, size*size*size*3)
	invMax := 1.0 / float64(size-1)
	idx := 0
	for b := 0; b < size; b++ {
		bs := float32(float64(b) * invMax)
		for g := 0; g < size; g++ {
			gs := float32(float64(g) * invMax)
			for r := 0; r < size; r++ {
				rs := float32(float64(r) * invMax)
				// Output R = input B, Output G = input G, Output B = input R
				lut[idx] = bs
				lut[idx+1] = gs
				lut[idx+2] = rs
				idx += 3
			}
		}
	}
	return lut
}

func encodeLutToBase64(lut []float32) string {
	buf := make([]byte, len(lut)*4)
	for i, v := range lut {
		binary.LittleEndian.PutUint32(buf[i*4:i*4+4], math.Float32bits(v))
	}
	return base64.StdEncoding.EncodeToString(buf)
}

func TestApplyLut3DToNRGBA_IdentityAndSwapRB(t *testing.T) {
	const lutSize = 33
	testPixels := []color.NRGBA{
		{R: 0, G: 0, B: 0, A: 0},
		{R: 255, G: 255, B: 255, A: 255},
		{R: 200, G: 100, B: 50, A: 128},
		{R: 13, G: 197, B: 241, A: 255},
		{R: 77, G: 144, B: 33, A: 64},
		{R: 255, G: 0, B: 128, A: 1},
	}

	// 1. Identity 33^3 LUT -> 0 error across all pixels
	idImg := image.NewNRGBA(image.Rect(0, 0, len(testPixels), 1))
	for x, p := range testPixels {
		idImg.SetNRGBA(x, 0, p)
	}
	applyLut3DToNRGBA(idImg, lutSize, buildIdentityLut3D(lutSize))

	for x, want := range testPixels {
		got := idImg.NRGBAAt(x, 0)
		if got != want {
			t.Fatalf("identity LUT pixel %d: got %+v, want %+v", x, got, want)
		}
	}

	// 2. R/B channel-swap 33^3 LUT -> verifies exact R-fastest indexing and alpha invariance
	swapImg := image.NewNRGBA(image.Rect(0, 0, len(testPixels), 1))
	for x, p := range testPixels {
		swapImg.SetNRGBA(x, 0, p)
	}
	applyLut3DToNRGBA(swapImg, lutSize, buildSwapRBLut3D(lutSize))

	for x, orig := range testPixels {
		got := swapImg.NRGBAAt(x, 0)
		want := color.NRGBA{R: orig.B, G: orig.G, B: orig.R, A: orig.A}
		if got != want {
			t.Fatalf("swap-RB LUT pixel %d (orig %+v): got %+v, want %+v", x, orig, got, want)
		}
	}
}

func TestExportBatchNative_StraightAlphaPNGRoundtrip(t *testing.T) {
	const lutSize = 33
	tmpDir := t.TempDir()
	inPath := filepath.Join(tmpDir, "alpha_source.png")
	outDir := filepath.Join(tmpDir, "out")

	src := image.NewNRGBA(image.Rect(0, 0, 4, 2))
	pixels := [2][4]color.NRGBA{
		{
			{R: 220, G: 40, B: 10, A: 0},    // fully transparent
			{R: 200, G: 120, B: 30, A: 128}, // semi-transparent
			{R: 15, G: 180, B: 240, A: 255}, // opaque
			{R: 90, G: 60, B: 210, A: 128},  // semi-transparent
		},
		{
			{R: 0, G: 0, B: 0, A: 0},
			{R: 255, G: 128, B: 64, A: 128},
			{R: 32, G: 64, B: 192, A: 255},
			{R: 170, G: 85, B: 10, A: 1},
		},
	}
	for y := 0; y < 2; y++ {
		for x := 0; x < 4; x++ {
			src.SetNRGBA(x, y, pixels[y][x])
		}
	}

	var pngBuf bytes.Buffer
	if err := png.Encode(&pngBuf, src); err != nil {
		t.Fatalf("encode source png: %v", err)
	}
	if err := os.WriteFile(inPath, pngBuf.Bytes(), 0o644); err != nil {
		t.Fatalf("write source png: %v", err)
	}

	bridge := &NativeFileBridge{}
	res, err := bridge.ExportBatchNative(NativeBatchExportRequest{
		OutputDir: outDir,
		Tasks: []NativeExportTask{
			{
				SourcePath:    inPath,
				OutputName:    "graded_alpha.png",
				Format:        "auto",
				Quality:       95,
				HasAlpha:      true,
				LutSize:       lutSize,
				LutDataBase64: encodeLutToBase64(buildSwapRBLut3D(lutSize)),
			},
		},
	})
	if err != nil {
		t.Fatalf("ExportBatchNative returned error: %v", err)
	}
	if res.ExportedCount != 1 || res.FailedCount != 0 || len(res.Items) != 1 {
		t.Fatalf("unexpected batch result: %+v", res)
	}
	item := res.Items[0]
	if item.Error != "" {
		t.Fatalf("item error: %s", item.Error)
	}
	if item.Width != 4 || item.Height != 2 {
		t.Fatalf("output dimensions got %dx%d, want 4x2", item.Width, item.Height)
	}

	outFile, err := os.Open(item.OutputPath)
	if err != nil {
		t.Fatalf("open exported png: %v", err)
	}
	defer outFile.Close()

	decoded, err := png.Decode(outFile)
	if err != nil {
		t.Fatalf("decode exported png: %v", err)
	}
	outNRGBA, ok := decoded.(*image.NRGBA)
	if !ok {
		t.Fatalf("expected *image.NRGBA output, got %T", decoded)
	}
	if outNRGBA.Bounds().Dx() != 4 || outNRGBA.Bounds().Dy() != 2 {
		t.Fatalf("decoded dimensions got %v, want 4x2", outNRGBA.Bounds())
	}

	for y := 0; y < 2; y++ {
		for x := 0; x < 4; x++ {
			orig := pixels[y][x]
			got := outNRGBA.NRGBAAt(x, y)
			want := color.NRGBA{R: orig.B, G: orig.G, B: orig.R, A: orig.A}
			if got != want {
				t.Fatalf("pixel (%d,%d): got %+v, want %+v", x, y, got, want)
			}
		}
	}
}

func injectExifOrientation(jpegBytes []byte, orientation uint16, littleEndian bool) []byte {
	// Build minimal APP1 Exif payload with 1 IFD0 entry (Tag 0x0112 = Orientation).
	var bo binary.ByteOrder = binary.BigEndian
	orderMark := "MM"
	if littleEndian {
		bo = binary.LittleEndian
		orderMark = "II"
	}

	tiff := make([]byte, 8+2+12+4)
	copy(tiff[0:2], orderMark)
	bo.PutUint16(tiff[2:4], 0x002A)
	bo.PutUint32(tiff[4:8], 8) // IFD0 immediately after 8-byte TIFF header
	bo.PutUint16(tiff[8:10], 1)
	// IFD0 entry: Tag=0x0112, Type=3 (SHORT), Count=1, Value=orientation
	bo.PutUint16(tiff[10:12], 0x0112)
	bo.PutUint16(tiff[12:14], 3)
	bo.PutUint32(tiff[14:18], 1)
	bo.PutUint16(tiff[18:20], orientation)
	bo.PutUint32(tiff[22:26], 0) // next IFD offset = 0

	app1Payload := append([]byte("Exif\x00\x00"), tiff...)
	segLen := uint16(len(app1Payload) + 2)

	var out bytes.Buffer
	out.Write(jpegBytes[:2]) // SOI 0xFF 0xD8
	out.Write([]byte{0xFF, 0xE1})
	_ = binary.Write(&out, binary.BigEndian, segLen)
	out.Write(app1Payload)
	out.Write(jpegBytes[2:])
	return out.Bytes()
}

func TestJPEGExifOrientation_ParseAndApply(t *testing.T) {
	// Create a 3x2 landscape JPEG (width=3, height=2) with distinct corner colors
	// and tag it with EXIF Orientation 6 (Rotate 90 CW -> 2x3 portrait).
	src := image.NewNRGBA(image.Rect(0, 0, 3, 2))
	src.SetNRGBA(0, 0, color.NRGBA{R: 255, G: 0, B: 0, A: 255})   // top-left red -> top-right after 90 CW
	src.SetNRGBA(2, 0, color.NRGBA{R: 0, G: 255, B: 0, A: 255})   // top-right green -> bottom-right
	src.SetNRGBA(0, 1, color.NRGBA{R: 0, G: 0, B: 255, A: 255})   // bottom-left blue -> top-left
	src.SetNRGBA(2, 1, color.NRGBA{R: 255, G: 255, B: 0, A: 255}) // bottom-right yellow -> bottom-left

	var jpgBuf bytes.Buffer
	if err := jpeg.Encode(&jpgBuf, src, &jpeg.Options{Quality: 100}); err != nil {
		t.Fatalf("encode jpeg: %v", err)
	}

	for _, le := range []bool{true, false} {
		withExif := injectExifOrientation(jpgBuf.Bytes(), 6, le)
		gotOrient := readJPEGExifOrientation(withExif)
		if gotOrient != 6 {
			t.Fatalf("readJPEGExifOrientation(littleEndian=%v): got %d, want 6", le, gotOrient)
		}
	}

	rot := applyExifOrientation(src, 6)
	if rot.Bounds().Dx() != 2 || rot.Bounds().Dy() != 3 {
		t.Fatalf("orientation 6 dims got %v, want 2x3", rot.Bounds())
	}
	if got := rot.NRGBAAt(1, 0); got != (color.NRGBA{R: 255, G: 0, B: 0, A: 255}) {
		t.Fatalf("orientation 6 top-right got %+v, want red", got)
	}
	if got := rot.NRGBAAt(0, 0); got != (color.NRGBA{R: 0, G: 0, B: 255, A: 255}) {
		t.Fatalf("orientation 6 top-left got %+v, want blue", got)
	}
}

func TestExportBatchNative_ConcurrentMixedFormats(t *testing.T) {
	const lutSize = 33
	tmpDir := t.TempDir()
	outDir := filepath.Join(tmpDir, "batch_out")

	idLutB64 := encodeLutToBase64(buildIdentityLut3D(lutSize))
	swapLutB64 := encodeLutToBase64(buildSwapRBLut3D(lutSize))

	// Create 3 PNG inputs and 3 JPEG inputs (including one with EXIF Orientation 6)
	var tasks []NativeExportTask

	for i := 0; i < 3; i++ {
		p := filepath.Join(tmpDir, "img_"+string(rune('a'+i))+".png")
		img := image.NewNRGBA(image.Rect(0, 0, 16+i, 12))
		for y := 0; y < 12; y++ {
			for x := 0; x < 16+i; x++ {
				img.SetNRGBA(x, y, color.NRGBA{R: uint8(x * 10), G: uint8(y * 15), B: 180, A: 200})
			}
		}
		var buf bytes.Buffer
		if err := png.Encode(&buf, img); err != nil {
			t.Fatalf("encode png %d: %v", i, err)
		}
		if err := os.WriteFile(p, buf.Bytes(), 0o644); err != nil {
			t.Fatalf("write png %d: %v", i, err)
		}
		format := "png"
		outName := "out_png_" + string(rune('a'+i)) + ".png"
		if i == 2 {
			// Verify WebP fallback writes lossless .png cleanly
			format = "webp"
			outName = "out_webp_fallback.webp"
		}
		tasks = append(tasks, NativeExportTask{
			SourcePath:    p,
			OutputName:    outName,
			Format:        format,
			Quality:       92,
			HasAlpha:      true,
			LutSize:       lutSize,
			LutDataBase64: swapLutB64,
		})
	}

	for i := 0; i < 3; i++ {
		p := filepath.Join(tmpDir, "photo_"+string(rune('0'+i))+".jpg")
		img := image.NewNRGBA(image.Rect(0, 0, 20, 10))
		for y := 0; y < 10; y++ {
			for x := 0; x < 20; x++ {
				img.SetNRGBA(x, y, color.NRGBA{R: 180, G: 90, B: 40, A: 255})
			}
		}
		var buf bytes.Buffer
		if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 95}); err != nil {
			t.Fatalf("encode jpeg %d: %v", i, err)
		}
		raw := buf.Bytes()
		if i == 1 {
			raw = injectExifOrientation(raw, 6, true) // 20x10 -> 10x20
		}
		if err := os.WriteFile(p, raw, 0o644); err != nil {
			t.Fatalf("write jpeg %d: %v", i, err)
		}
		tasks = append(tasks, NativeExportTask{
			SourcePath:    p,
			OutputName:    "out_jpg_" + string(rune('0'+i)) + ".jpg",
			Format:        "auto",
			Quality:       90,
			HasAlpha:      false,
			LutSize:       lutSize,
			LutDataBase64: idLutB64,
		})
	}

	res, err := exportBatchNative(NativeBatchExportRequest{
		OutputDir: outDir,
		Tasks:     tasks,
	})
	if err != nil {
		t.Fatalf("exportBatchNative failed: %v", err)
	}
	if res.ExportedCount != 6 || res.FailedCount != 0 || len(res.Items) != 6 {
		t.Fatalf("unexpected counts: exported=%d failed=%d items=%d", res.ExportedCount, res.FailedCount, len(res.Items))
	}

	// Verify deterministic ordering and output files on disk
	if res.Items[2].OutputName != "out_webp_fallback.png" {
		t.Fatalf("expected webp fallback name out_webp_fallback.png, got %q", res.Items[2].OutputName)
	}
	// Task index 4 is photo_1.jpg with EXIF orientation 6 -> 10x20
	if res.Items[4].Width != 10 || res.Items[4].Height != 20 {
		t.Fatalf("EXIF orientation 6 jpeg got %dx%d, want 10x20", res.Items[4].Width, res.Items[4].Height)
	}

	for i, item := range res.Items {
		if item.Error != "" {
			t.Fatalf("item %d unexpected error: %s", i, item.Error)
		}
		info, statErr := os.Stat(item.OutputPath)
		if statErr != nil || info.Size() == 0 {
			t.Fatalf("item %d missing or empty output at %s: %v", i, item.OutputPath, statErr)
		}
	}
}

func TestReadLocalFileBase64(t *testing.T) {
	tmpDir := t.TempDir()
	filePath := filepath.Join(tmpDir, "sample.png")
	content := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}
	if err := os.WriteFile(filePath, content, 0o644); err != nil {
		t.Fatalf("write sample file: %v", err)
	}

	bridge := &NativeFileBridge{}
	payload, err := bridge.ReadLocalFileBase64(filePath)
	if err != nil {
		t.Fatalf("ReadLocalFileBase64 failed: %v", err)
	}
	if payload.Name != "sample.png" || payload.Mime != "image/png" || payload.Path != filepath.Clean(filePath) {
		t.Fatalf("unexpected payload metadata: %+v", payload)
	}
	decoded, err := base64.StdEncoding.DecodeString(payload.Base64Data)
	if err != nil || !bytes.Equal(decoded, content) {
		t.Fatalf("decoded base64 mismatch: err=%v len=%d", err, len(decoded))
	}
}

func TestResolveImagePaths_DirectoryScanAndDedup(t *testing.T) {
	tmpDir := t.TempDir()
	subDir := filepath.Join(tmpDir, "posters")
	hiddenDir := filepath.Join(tmpDir, ".hidden")
	if err := os.MkdirAll(subDir, 0o755); err != nil {
		t.Fatalf("mkdir posters: %v", err)
	}
	if err := os.MkdirAll(hiddenDir, 0o755); err != nil {
		t.Fatalf("mkdir hidden: %v", err)
	}

	validA := filepath.Join(tmpDir, "a.png")
	validB := filepath.Join(subDir, "b.JPG")
	ignoredTxt := filepath.Join(tmpDir, "readme.txt")
	ignoredHidden := filepath.Join(hiddenDir, "secret.png")

	for _, p := range []string{validA, validB, ignoredTxt, ignoredHidden} {
		if err := os.WriteFile(p, []byte("x"), 0o644); err != nil {
			t.Fatalf("write %s: %v", p, err)
		}
	}

	bridge := &NativeFileBridge{}
	got, err := bridge.ResolveImagePaths([]string{tmpDir, validA})
	if err != nil {
		t.Fatalf("ResolveImagePaths failed: %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("expected 2 unique resolved images, got %d: %v", len(got), got)
	}
	if got[0] != filepath.Clean(validA) || got[1] != filepath.Clean(validB) {
		t.Fatalf("unexpected resolved order: %v", got)
	}
}
