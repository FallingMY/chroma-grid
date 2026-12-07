package main

import (
	"encoding/base64"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

	"github.com/egoist/mygo"
)

// NativeFileBridge exposes native OS file dialogs and direct lossless disk I/O
// to the React/WebGL2 frontend via auto-generated typed bindings in src/mygo.ts.
type NativeFileBridge struct {
	mu  sync.RWMutex
	win *mygo.Window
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
func (b *NativeFileBridge) PickExportDirectory() (string, error) {
	paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
		Parent:            b.getWindow(),
		Title:             "选择无损原图导出目录",
		ButtonLabel:       "导出到此目录",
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
func (b *NativeFileBridge) SaveBase64File(defaultName, base64Data string) (string, error) {
	cleanName := filepath.Base(strings.TrimSpace(defaultName))
	if cleanName == "" {
		cleanName = "chromagrid_export.png"
	}
	targetPath, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:            b.getWindow(),
		Title:             "保存文件",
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
func (b *NativeFileBridge) SaveTextFile(defaultName, content string) (string, error) {
	cleanName := filepath.Base(strings.TrimSpace(defaultName))
	if cleanName == "" {
		cleanName = "chromagrid.cube"
	}
	targetPath, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
		Parent:            b.getWindow(),
		Title:             "保存文件",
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

func main() {
	bridge := &NativeFileBridge{}
	mygo.Bind(bridge)

	mygo.App.WhenReady(func() {
		win := mygo.NewWindow(mygo.WindowOptions{
			Title:           "ChromaGrid — Lossless Multi-Image Color Harmonizer",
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
