package main

import (
	"encoding/base64"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"

	"github.com/egoist/mygo"
)

// NativeFileBridge exposes native OS file dialogs and direct lossless disk I/O
// to the React/WebGL2 frontend via auto-generated typed bindings in src/mygo.ts.
type NativeFileBridge struct {
	mu     sync.RWMutex
	win    *mygo.Window
	menuCt *menuController
}

func (b *NativeFileBridge) setWindow(w *mygo.Window) {
	b.mu.Lock()
	b.win = w
	b.mu.Unlock()
}

func (b *NativeFileBridge) getWindow() *mygo.Window {
	b.mu.RLock()
	defer b.mu.RUnlock()
	return b.win
}

// RuntimeInfo reports desktop host details for HostBridge detection.
type RuntimeInfo struct {
	Runtime   string `json:"runtime"`
	OS        string `json:"os"`
	Arch      string `json:"arch"`
	GoVersion string `json:"goVersion"`
}

// LocalFilePayload carries a disk-read file's metadata and base64 bytes so the
// frontend can build a proxy bitmap while preserving the native sourcePath.
type LocalFilePayload struct {
	Name       string `json:"name"`
	Path       string `json:"path"`
	Mime       string `json:"mime"`
	Base64Data string `json:"base64Data"`
}

func (b *NativeFileBridge) RuntimeInfo() RuntimeInfo {
	return RuntimeInfo{
		Runtime:   "mygo",
		OS:        runtime.GOOS,
		Arch:      runtime.GOARCH,
		GoVersion: runtime.Version(),
	}
}

// PickExportDirectory opens a native OS folder picker for batch lossless export.
// Returns an empty string if the user cancels.
func (b *NativeFileBridge) PickExportDirectory(title, buttonLabel string) (string, error) {
	dialogTitle := strings.TrimSpace(title)
	if dialogTitle == "" {
		dialogTitle = "Select Export Directory"
	}
	confirmLabel := strings.TrimSpace(buttonLabel)
	if confirmLabel == "" {
		confirmLabel = "Export Here"
	}
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:            b.getWindow(),
		Title:             dialogTitle,
		ButtonLabel:       confirmLabel,
		Directory:         true,
		CreateDirectories: true,
	})
	if err != nil {
		return "", err
	}
	if len(paths) == 0 {
		return "", nil
	}
	return paths[0], nil
}

// PickImportFiles opens a native OS multi-file picker restricted to supported image formats.
// Returns an empty slice if the user cancels.
func (b *NativeFileBridge) PickImportFiles(title, buttonLabel string) ([]string, error) {
	dialogTitle := strings.TrimSpace(title)
	if dialogTitle == "" {
		dialogTitle = "Import Images"
	}
	confirmLabel := strings.TrimSpace(buttonLabel)
	if confirmLabel == "" {
		confirmLabel = "Import"
	}
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:      b.getWindow(),
		Title:       dialogTitle,
		ButtonLabel: confirmLabel,
		Multiple:    true,
		Filters: []mygo.FileFilter{
			{
				Name:       "Images",
				Extensions: []string{"png", "jpg", "jpeg", "webp"},
			},
		},
	})
	if err != nil {
		return nil, err
	}
	if paths == nil {
		return []string{}, nil
	}
	return paths, nil
}

func isSupportedImageExt(path string) bool {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".png", ".jpg", ".jpeg", ".webp", ".avif", ".bmp":
		return true
	default:
		return false
	}
}

// ResolveImagePaths expands dropped files and directories into a deduplicated,
// deterministically sorted list of supported image file paths (capped at 500 files).
func (b *NativeFileBridge) ResolveImagePaths(paths []string) ([]string, error) {
	const maxResolved = 500
	seen := make(map[string]struct{}, len(paths))
	out := make([]string, 0, len(paths))

	addFile := func(p string) {
		if len(out) >= maxResolved || !isSupportedImageExt(p) {
			return
		}
		clean := filepath.Clean(p)
		key := strings.ToLower(clean)
		if _, exists := seen[key]; exists {
			return
		}
		seen[key] = struct{}{}
		out = append(out, clean)
	}

	for _, raw := range paths {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" || len(out) >= maxResolved {
			continue
		}
		info, err := os.Stat(trimmed)
		if err != nil {
			continue
		}
		if !info.IsDir() {
			addFile(trimmed)
			continue
		}
		_ = filepath.WalkDir(trimmed, func(p string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return nil
			}
			if len(out) >= maxResolved {
				return fs.SkipAll
			}
			if d.IsDir() {
				// Skip hidden dot-directories (e.g. .git)
				if p != trimmed && strings.HasPrefix(d.Name(), ".") {
					return filepath.SkipDir
				}
				return nil
			}
			addFile(p)
			return nil
		})
	}

	sort.Strings(out)
	return out, nil
}

// ReadLocalFileBase64 reads an image file from disk and returns its metadata and base64 payload.
func (b *NativeFileBridge) ReadLocalFileBase64(filePath string) (LocalFilePayload, error) {
	trimmed := strings.TrimSpace(filePath)
	if trimmed == "" {
		return LocalFilePayload{}, fmt.Errorf("file path is empty")
	}
	cleanPath := filepath.Clean(trimmed)
	raw, err := os.ReadFile(cleanPath)
	if err != nil {
		return LocalFilePayload{}, fmt.Errorf("read local file %s: %w", cleanPath, err)
	}
	mimeType := detectImageMime(cleanPath, raw)
	return LocalFilePayload{
		Name:       filepath.Base(cleanPath),
		Path:       cleanPath,
		Mime:       mimeType,
		Base64Data: base64.StdEncoding.EncodeToString(raw),
	}, nil
}

func detectImageMime(filePath string, data []byte) string {
	switch strings.ToLower(filepath.Ext(filePath)) {
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	default:
		if len(data) > 0 {
			return http.DetectContentType(data)
		}
		return "application/octet-stream"
	}
}

// WriteBase64ToDirectory writes a single graded image or archive straight into dirPath.
func (b *NativeFileBridge) WriteBase64ToDirectory(dirPath, fileName, base64Data string) (string, error) {
	if strings.TrimSpace(dirPath) == "" {
		return "", fmt.Errorf("export directory path is empty")
	}
	cleanName := filepath.Base(strings.TrimSpace(fileName))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		return "", fmt.Errorf("invalid output filename: %q", fileName)
	}
	raw, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return "", fmt.Errorf("decode base64 payload: %w", err)
	}
	targetPath := filepath.Join(dirPath, cleanName)
	if err := os.WriteFile(targetPath, raw, 0o644); err != nil {
		return "", fmt.Errorf("write file %s: %w", targetPath, err)
	}
	return targetPath, nil
}

// SaveBase64File prompts a native OS Save dialog and writes binary data directly to disk.
// Returns an empty string if the user cancels.
func (b *NativeFileBridge) SaveBase64File(defaultName, base64Data, title string) (string, error) {
	cleanName := filepath.Base(strings.TrimSpace(defaultName))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		cleanName = "chromagrid_export.png"
	}
	dialogTitle := strings.TrimSpace(title)
	if dialogTitle == "" {
		dialogTitle = "Save File"
	}
	targetPath, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:            b.getWindow(),
		Title:             dialogTitle,
		DefaultPath:       cleanName,
		CreateDirectories: true,
	})
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(targetPath) == "" {
		return "", nil
	}
	raw, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return "", fmt.Errorf("decode base64 payload: %w", err)
	}
	if err := os.WriteFile(targetPath, raw, 0o644); err != nil {
		return "", fmt.Errorf("write file %s: %w", targetPath, err)
	}
	return targetPath, nil
}

// SaveTextFile prompts a native OS Save dialog and writes UTF-8 text (.cube / .json).
// Returns an empty string if the user cancels.
func (b *NativeFileBridge) SaveTextFile(defaultName, content, title string) (string, error) {
	cleanName := filepath.Base(strings.TrimSpace(defaultName))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		cleanName = "chromagrid.cube"
	}
	dialogTitle := strings.TrimSpace(title)
	if dialogTitle == "" {
		dialogTitle = "Save File"
	}
	targetPath, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:            b.getWindow(),
		Title:             dialogTitle,
		DefaultPath:       cleanName,
		CreateDirectories: true,
	})
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(targetPath) == "" {
		return "", nil
	}
	if err := os.WriteFile(targetPath, []byte(content), 0o644); err != nil {
		return "", fmt.Errorf("write text file %s: %w", targetPath, err)
	}
	return targetPath, nil
}

// ExportBatchNative runs multi-core native disk-to-disk 3D LUT grading and encoding.
func (b *NativeFileBridge) ExportBatchNative(req NativeBatchExportRequest) (NativeBatchExportResult, error) {
	return exportBatchNative(req)
}

// SyncMenuState synchronizes frontend locale and workspace state into the macOS native menu bar.
// On Windows and Linux this is a no-op because window menu bars are intentionally disabled.
func (b *NativeFileBridge) SyncMenuState(state MenuSyncState) {
	if b.menuCt != nil {
		b.menuCt.sync(state)
	}
}

func main() {
	bridge := &NativeFileBridge{}
	bridge.menuCt = newMenuController(bridge)
	mygo.Bind(bridge)

	// Force dark native window chrome & dialogs to match ChromaGrid's neutral-gray studio palette
	mygo.Theme.SetSource(mygo.ThemeDark)

	mygo.App.WhenReady(func() {
		// Install system menu bar strictly on macOS; explicitly disable window menu bar on Windows/Linux
		bridge.menuCt.initPlatformMenu()

		win := mygo.NewWindow(mygo.WindowOptions{
			Title:           "ChromaGrid — Lossless Multi-Image Color Studio",
			Width:           1440,
			Height:          900,
			MinWidth:        960,
			MinHeight:       620,
			BackgroundColor: "#0e0e0e",
			StateKey:        "main",
			URL:             "/",
		})
		bridge.setWindow(win)
	})

	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
