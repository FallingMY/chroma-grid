package main

import (
	"runtime"
	"sync"

	"github.com/egoist/mygo"
)

// MenuActionPayload is emitted from the native macOS menu bar to the frontend.
type MenuActionPayload struct {
	Action string `json:"action"`
	Value  string `json:"value,omitempty"`
}

// MenuSyncState mirrors frontend UI/locale state into the native macOS menu bar.
type MenuSyncState struct {
	Locale        string `json:"locale"`
	HasImages     bool   `json:"hasImages"`
	HasIncluded   bool   `json:"hasIncluded"`
	CanUndo       bool   `json:"canUndo"`
	CanRedo       bool   `json:"canRedo"`
	ReferenceMode string `json:"referenceMode"`
	MatchMode     string `json:"matchMode"`
	LayoutMode    string `json:"layoutMode"`
	InspectorOpen bool   `json:"inspectorOpen"`
}

// MenuActionEvent delivers native menu commands to the active webview page.
var MenuActionEvent = mygo.NewEvent[MenuActionPayload]("chromagrid:menu-action")

type menuController struct {
	mu         sync.Mutex
	menu       *mygo.Menu
	lastLocale string
	bridge     *NativeFileBridge
}

func newMenuController(bridge *NativeFileBridge) *menuController {
	return &menuController{bridge: bridge}
}

func (mc *menuController) emit(action, value string) {
	win := mc.bridge.getWindow()
	if win == nil {
		return
	}
	_ = MenuActionEvent.Emit(win, MenuActionPayload{
		Action: action,
		Value:  value,
	})
}

// initPlatformMenu installs a native system menu bar on macOS only.
// On Windows and Linux, it explicitly clears the window menu bar so windows stay sleek and chrome-free.
func (mc *menuController) initPlatformMenu() {
	if runtime.GOOS != "darwin" {
		mygo.App.SetMenu(nil)
		return
	}
	mc.sync(MenuSyncState{
		Locale:        "en",
		HasImages:     false,
		HasIncluded:   false,
		CanUndo:       false,
		CanRedo:       false,
		ReferenceMode: "single-image",
		MatchMode:     "tonal",
		LayoutMode:    "masonry",
		InspectorOpen: true,
	})
}

func (mc *menuController) sync(state MenuSyncState) {
	if runtime.GOOS != "darwin" {
		return
	}
	mc.mu.Lock()
	defer mc.mu.Unlock()

	locale := state.Locale
	if locale != "zh-CN" {
		locale = "en"
	}

	if mc.menu == nil || mc.lastLocale != locale {
		mc.menu = mc.buildMacMenu(locale, state)
		mc.lastLocale = locale
		mygo.App.SetMenu(mc.menu)
		return
	}

	setEnabled := func(id string, enabled bool) {
		if item := mc.menu.ItemByID(id); item != nil {
			item.SetEnabled(enabled)
		}
	}
	setChecked := func(id string, checked bool) {
		if item := mc.menu.ItemByID(id); item != nil {
			item.SetChecked(checked)
		}
	}

	setEnabled("file-export-batch", state.HasIncluded)
	setEnabled("file-export-cube", state.HasImages)
	setEnabled("file-save-preset", state.HasImages)
	setEnabled("edit-undo", state.CanUndo)
	setEnabled("edit-redo", state.CanRedo)
	setEnabled("edit-clear-all", state.HasImages)
	setEnabled("color-ref-single", state.HasImages)
	setEnabled("color-ref-consensus", state.HasImages)
	setEnabled("color-mode-tonal", state.HasImages)
	setEnabled("color-mode-palette", state.HasImages)

	setChecked("color-ref-single", state.ReferenceMode == "single-image")
	setChecked("color-ref-consensus", state.ReferenceMode == "consensus")
	setChecked("color-mode-tonal", state.MatchMode == "tonal")
	setChecked("color-mode-palette", state.MatchMode == "palette")
	setChecked("view-inspector", state.InspectorOpen)
	setChecked("view-layout-masonry", state.LayoutMode == "masonry")
	setChecked("view-layout-uniform", state.LayoutMode == "uniform")
	setChecked("view-layout-justified", state.LayoutMode == "justified")
	setChecked("view-lang-zh", locale == "zh-CN")
	setChecked("view-lang-en", locale == "en")
}

func (mc *menuController) buildMacMenu(locale string, s MenuSyncState) *mygo.Menu {
	zh := locale == "zh-CN"
	tr := func(enStr, zhStr string) string {
		if zh {
			return zhStr
		}
		return enStr
	}

	click := func(action, value string) func(*mygo.MenuItem, *mygo.Window) {
		return func(_ *mygo.MenuItem, _ *mygo.Window) {
			mc.emit(action, value)
		}
	}

	return mygo.NewMenu([]*mygo.MenuItem{
		{
			Label: "ChromaGrid",
			Submenu: []*mygo.MenuItem{
				{
					ID:    "app-about",
					Label: tr("About ChromaGrid", "关于 ChromaGrid"),
					Click: click("open-about", ""),
				},
				mygo.Separator(),
				{
					ID:          "app-settings",
					Label:       tr("Settings…", "偏好设置…"),
					Accelerator: "Cmd+,",
					Click:       click("open-settings", ""),
				},
				mygo.Separator(),
				{Role: mygo.RoleServices},
				mygo.Separator(),
				{Role: mygo.RoleHide},
				{Role: mygo.RoleHideOthers},
				{Role: mygo.RoleUnhide},
				mygo.Separator(),
				{Role: mygo.RoleQuit},
			},
		},
		{
			Label: tr("File", "文件"),
			Submenu: []*mygo.MenuItem{
				{
					ID:          "file-import",
					Label:       tr("Import Images…", "导入图片…"),
					Accelerator: "Cmd+O",
					Click:       click("import-images", ""),
				},
				{
					ID:    "file-demo",
					Label: tr("Load Sample Assets", "载入示例素材"),
					Click: click("load-demo", ""),
				},
				mygo.Separator(),
				{
					ID:          "file-export-batch",
					Label:       tr("Export Images…", "批量导出原图…"),
					Accelerator: "Cmd+E",
					Disabled:    !s.HasIncluded,
					Click:       click("open-export", ""),
				},
				{
					ID:          "file-export-cube",
					Label:       tr("Export Selected .cube LUT…", "导出选中图 .cube 滤镜…"),
					Accelerator: "Shift+Cmd+E",
					Disabled:    !s.HasImages,
					Click:       click("export-cube", ""),
				},
				mygo.Separator(),
				{
					ID:       "file-save-preset",
					Label:    tr("Save Color Preset…", "保存色彩预设…"),
					Disabled: !s.HasImages,
					Click:    click("save-preset", ""),
				},
				mygo.Separator(),
				{Role: mygo.RoleClose},
			},
		},
		{
			Label: tr("Edit", "编辑"),
			Submenu: []*mygo.MenuItem{
				{
					ID:          "edit-undo",
					Label:       tr("Undo", "撤销"),
					Accelerator: "Cmd+Z",
					Disabled:    !s.CanUndo,
					Click:       click("undo", ""),
				},
				{
					ID:          "edit-redo",
					Label:       tr("Redo", "重做"),
					Accelerator: "Shift+Cmd+Z",
					Disabled:    !s.CanRedo,
					Click:       click("redo", ""),
				},
				mygo.Separator(),
				{Role: mygo.RoleCut},
				{Role: mygo.RoleCopy},
				{Role: mygo.RolePaste},
				{Role: mygo.RoleSelectAll},
				mygo.Separator(),
				{
					ID:       "edit-clear-all",
					Label:    tr("Clear Canvas…", "清空画布…"),
					Disabled: !s.HasImages,
					Click:    click("request-clear", ""),
				},
			},
		},
		{
			Label: tr("Color", "调色"),
			Submenu: []*mygo.MenuItem{
				{
					ID:       "color-ref-single",
					Label:    tr("Reference Image Mode", "参考图模式"),
					Type:     mygo.MenuItemRadio,
					Checked:  s.ReferenceMode == "single-image",
					Disabled: !s.HasImages,
					Click:    click("set-ref-mode", "single-image"),
				},
				{
					ID:       "color-ref-consensus",
					Label:    tr("Consensus Mode", "共性均值模式"),
					Type:     mygo.MenuItemRadio,
					Checked:  s.ReferenceMode == "consensus",
					Disabled: !s.HasImages,
					Click:    click("set-ref-mode", "consensus"),
				},
				mygo.Separator(),
				{
					ID:       "color-mode-tonal",
					Label:    tr("Tonal-Zone Alignment", "影调三区对齐"),
					Type:     mygo.MenuItemRadio,
					Checked:  s.MatchMode == "tonal",
					Disabled: !s.HasImages,
					Click:    click("set-match-mode", "tonal"),
				},
				{
					ID:       "color-mode-palette",
					Label:    tr("Palette Mode", "色板重构模式"),
					Type:     mygo.MenuItemRadio,
					Checked:  s.MatchMode == "palette",
					Disabled: !s.HasImages,
					Click:    click("set-match-mode", "palette"),
				},
			},
		},
		{
			Label: tr("View", "视图"),
			Submenu: []*mygo.MenuItem{
				{
					ID:          "view-inspector",
					Label:       tr("Inspector Panel", "调色面板"),
					Type:        mygo.MenuItemCheckbox,
					Checked:     s.InspectorOpen,
					Accelerator: "Cmd+\\",
					Click:       click("toggle-inspector", ""),
				},
				mygo.Separator(),
				{
					ID:      "view-layout-masonry",
					Label:   tr("Smart Masonry", "智能瀑布流"),
					Type:    mygo.MenuItemRadio,
					Checked: s.LayoutMode == "masonry",
					Click:   click("set-layout", "masonry"),
				},
				{
					ID:      "view-layout-uniform",
					Label:   tr("Uniform Grid", "等宽对齐网格"),
					Type:    mygo.MenuItemRadio,
					Checked: s.LayoutMode == "uniform",
					Click:   click("set-layout", "uniform"),
				},
				{
					ID:      "view-layout-justified",
					Label:   tr("Justified Rows", "等高自适应行"),
					Type:    mygo.MenuItemRadio,
					Checked: s.LayoutMode == "justified",
					Click:   click("set-layout", "justified"),
				},
				mygo.Separator(),
				{
					Label: tr("Language", "界面语言"),
					Submenu: []*mygo.MenuItem{
						{
							ID:      "view-lang-zh",
							Label:   "简体中文",
							Type:    mygo.MenuItemRadio,
							Checked: zh,
							Click:   click("set-locale", "zh-CN"),
						},
						{
							ID:      "view-lang-en",
							Label:   "English",
							Type:    mygo.MenuItemRadio,
							Checked: !zh,
							Click:   click("set-locale", "en"),
						},
					},
				},
				mygo.Separator(),
				{Role: mygo.RoleToggleFullScreen},
			},
		},
		{
			Role: mygo.RoleWindowMenu,
		},
		{
			Label: tr("Help", "帮助"),
			Role:  mygo.RoleHelp,
			Submenu: []*mygo.MenuItem{
				{
					ID:    "help-guide",
					Label: tr("Workflow Guide & Shortcuts", "使用指南与快捷键"),
					Click: click("open-help", ""),
				},
				{
					ID:    "help-tour",
					Label: tr("Replay Interactive Tour", "重新开始交互引导"),
					Click: click("restart-tour", ""),
				},
			},
		},
	})
}
