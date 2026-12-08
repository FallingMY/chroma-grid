export type Locale = 'en' | 'zh-CN';

export const LOCALE_STORAGE_KEY = 'chromagrid_locale_v1';

export interface Translations {
  brandSubtitle: string;
  common: {
    cancel: string;
    reset: string;
    close: string;
    skip: string;
    prev: string;
    next: string;
    done: string;
    custom: string;
    current: string;
    reference: string;
    original: string;
    after: string;
    locked: string;
    excluded: string;
    alphaTag: string;
    refBadge: string;
    consensus: string;
    refOnly: string;
  };
  header: {
    importImages: string;
    importing: string;
    undo: string;
    undoTitle: string;
    redo: string;
    redoTitle: string;
    clearAllAria: string;
    clearAllTitle: string;
    refSourceAria: string;
    refSingle: string;
    refConsensus: string;
    matchModeAria: string;
    modeTonal: string;
    modeTonalTitle: string;
    modePalette: string;
    modePaletteTitle: string;
    modePaletteFromConsensusTitle: string;
    holdCompareAria: string;
    holdCompareTitle: string;
    holdCompareActive: string;
    holdCompareIdle: string;
    bgLabel: string;
    bgTitle: string;
    bgCustom: string;
    bgToggleAria: string;
    bgPresets: Record<string, string>;
    exportCubeAria: string;
    exportCubeTitle: string;
    exportImages: string;
    exportImagesTitle: string;
    exportImagesDisabledTitle: string;
    helpAria: string;
    helpTitle: string;
    toggleInspectorClose: string;
    toggleInspectorOpen: string;
    langToggleTitle: string;
  };
  stage: {
    dropTitle: string;
    dropSub: string;
    emptyTitle: string;
    emptyDesc: string;
    pipelineSteps: [string, string, string, string];
    pickOrDrop: string;
    loadDemo: string;
    loadingDemo: string;
    emptyFooter: string;
    cardRefAria: string;
    cardSelectedAria: string;
    setAsRef: string;
    holdCardOriginal: string;
    focusCompare: string;
    exportSingle: string;
    excludeMatch: string;
    includeMatch: string;
    removeImage: string;
    confirmRemove: string;
    moreActions: string;
    exportCardCube: string;
    resetCardGrading: string;
    layoutMasonry: string;
    layoutUniform: string;
    layoutJustified: string;
    columns: string;
    gap: string;
    checkerOn: string;
    checkerOff: string;
    checkerOnTitle: string;
    checkerOffTitle: string;
    cardCountHint: (n: number) => string;
    shelfLabel: (n: number) => string;
    shelfTitle: string;
    shelfSubtitle: string;
    shelfEmptyAllTitle: string;
    shelfEmptyAllDesc: string;
    restoreAll: string;
    restoreToStage: string;
    parkedRefSub: string;
    parkedRefPillTitle: (name: string) => string;
  };
  inspector: {
    noSelection: string;
    stageTabsAria: string;
    tabStage1: string;
    tabStage2: string;
    tabStage3: string;
    stage1Empty: string;
    stage1Title: string;
    autoPreNorm: string;
    autoPreNormDesc: string;
    exposure: string;
    exposureTip: string;
    blacks: string;
    blacksTip: string;
    whites: string;
    whitesTip: string;
    wbTemp: string;
    wbTempTip: string;
    wbTint: string;
    wbTintTip: string;
    applyStage1All: string;
    stage2Empty: string;
    selectedIsRefHint: string;
    tonalTitle: string;
    lumaAlign: string;
    lumaAlignTip: string;
    shadowTint: string;
    shadowTintTip: string;
    midtoneTint: string;
    midtoneTintTip: string;
    highlightTint: string;
    highlightTintTip: string;
    chromaCeiling: string;
    chromaCeilingTip: string;
    huePull: string;
    huePullTip: string;
    paletteTitle: string;
    swatchCount: string;
    swatchCountTip: string;
    swatchCountUnit: (n: number) => string;
    paletteStrength: string;
    paletteStrengthTip: string;
    preLuma: string;
    preLumaTip: string;
    smoothness: string;
    smoothnessTip: string;
    lockNeutral: string;
    lockNeutralDesc: string;
    chromaOnly: string;
    chromaOnlyDesc: string;
    swatchRefDisabledReason: string;
    perImageStrengthTitle: string;
    restoreGlobalStrength: string;
    followGlobalStrength: string;
    customImageStrength: string;
    stage3Empty: string;
    stage3Title: string;
    resetGlobal: string;
    globalTemp: string;
    globalTint: string;
    globalContrast: string;
    globalContrastTip: string;
    globalSaturation: string;
    globalSaturationTip: string;
    matteFade: string;
    matteFadeTip: string;
    splitToning: string;
    splitShadow: string;
    splitHighlight: string;
    hueLabel: string;
    strengthLabel: string;
    loadPreset: string;
    savePreset: string;
  };
  diagnostic: {
    empty: string;
    reanalyzing: string;
    metricsTooltip: string;
    lumaPrefix: string;
    satPrefix: string;
    histogramAria: string;
    srcShort: string;
    refShort: string;
  };
  swatchMapper: {
    empty: string;
    title: string;
    resetPairing: string;
    resetPairingTitle: string;
    sourceTip: (hex: string) => string;
    targetLockedTip: string;
    targetPickTip: string;
    pinTip: string;
    unpinTip: string;
    muteTip: string;
    unmuteTip: string;
    refColors: string;
    mapToRefTip: (hex: string) => string;
    customColorTitle: string;
  };
  focusModal: {
    dialogAria: (name: string) => string;
    viewModeAria: string;
    splitTab: string;
    sideBySideTab: string;
    sideBySideDisabledTip: string;
    sideBySideTip: string;
    exportCube: string;
    exportOriginal: string;
    closeAria: string;
    prevAria: string;
    nextAria: string;
    curtainAria: string;
    beforeBadge: string;
    afterBadge: string;
    refLabel: (name: string) => string;
    afterLabel: (name: string) => string;
  };
  exportModal: {
    title: string;
    subtitle: (count: number, alpha: number) => string;
    closeAria: string;
    zeroImagesWarn: string;
    destinationLabel: string;
    destDirectory: string;
    destDirectoryDesc: string;
    destDirectoryUnsupported: string;
    destZip: string;
    destZipDesc: string;
    formatLabel: string;
    formatAuto: string;
    formatPng: string;
    formatJpeg: string;
    formatWebp: string;
    jpegAlphaWarn: string;
    qualityLabel: string;
    suffixLabel: string;
    guaranteeWeb: string;
    guaranteeMyGo: string;
    startExport: string;
    exporting: string;
  };
  confirmClear: {
    title: (count: number) => string;
    desc: string;
    confirm: string;
  };
  onboarding: {
    welcomeTitle: string;
    welcomeDescPre: string;
    welcomeDuration: string;
    welcomeDescPost: string;
    card1Title: string;
    card1Sub: string;
    card2Title: string;
    card2Sub: string;
    card3Title: string;
    card3Sub: string;
    startWithDemo: string;
    startTour: string;
    preparingDemo: string;
    decline: string;
    helpHintPre: string;
    helpHintMid: string;
    helpHintPost: string;
    tipPrefix: string;
    finishBtn: string;
    exitAria: string;
    steps: Array<{
      id: 'stage' | 'modes' | 'inspector' | 'compare' | 'export';
      title: string;
      subtitle: string;
      body: string;
      tip: string;
    }>;
  };
  helpModal: {
    title: string;
    subtitle: string;
    closeAria: string;
    tourBannerTitle: string;
    tourBannerDesc: string;
    restartTour: string;
    workflowTitle: string;
    workflows: Array<{ title: string; desc: string }>;
    shortcutsTitle: string;
    shortcuts: Array<{ keys: string; desc: string }>;
    privacyNote: string;
  };
  status: {
    exportingProgress: (current: number, total: number) => string;
    importingProgress: (current: number, total: number) => string;
  };
  toasts: {
    undone: string;
    redone: string;
    undoAction: string;
    cardReset: (name: string) => string;
    noValidImages: string;
    decodeFailed: string;
    importedPartial: (ok: number, failed: number) => string;
    importedOk: (ok: number) => string;
    pastedOk: (ok: number) => string;
    duplicatesSkipped: (count: number) => string;
    demoLoaded: string;
    removed: (name: string) => string;
    cleared: (count: number) => string;
    consensusSwitchedTonal: string;
    paletteSwitchedSingleRef: string;
    appliedStage1All: string;
    presetSaved: string;
    presetLoaded: (name: string) => string;
    presetError: (msg: string) => string;
    selectImageFirst: string;
    cubeExported: (name: string) => string;
    singleExported: (name: string, w: number, h: number) => string;
    exportFailed: (msg: string) => string;
    noIncludedImages: string;
    exportCancelled: string;
    batchExportedDir: (count: number, dir: string, nativeFast?: boolean) => string;
    batchExportedZip: (count: number, zip: string) => string;
    batchExportFailed: (msg: string) => string;
    declineHint: string;
    tourCompleted: string;
    shelvedImage: (name: string) => string;
    shelvedAsRef: (name: string) => string;
    restoredImage: (name: string) => string;
    restoredAllExcluded: (count: number) => string;
  };
  nativeDialogs: {
    pickExportDirTitle: string;
    pickExportDirBtn: string;
    pickImportImagesTitle: string;
    pickImportImagesBtn: string;
    saveFileTitle: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  'zh-CN': {
    brandSubtitle: '无损色彩工作台',
    common: {
      cancel: '取消',
      reset: '重置',
      close: '关闭',
      skip: '跳过',
      prev: '上一步',
      next: '下一步',
      done: '完成',
      custom: '自选',
      current: '当前',
      reference: '参考图',
      original: '原图',
      after: '调色后',
      locked: '已锁定',
      excluded: '已排除',
      alphaTag: '透明底',
      refBadge: 'REF',
      consensus: '共性均值',
      refOnly: '仅作参考',
    },
    header: {
      importImages: '导入图片',
      importing: '导入中…',
      undo: '撤销',
      undoTitle: '撤销 (Ctrl/Cmd + Z)',
      redo: '重做',
      redoTitle: '重做 (Ctrl/Cmd + Shift + Z)',
      clearAllAria: '清空全部图片',
      clearAllTitle: '清空画布（需二次确认）',
      refSourceAria: '参考基准源',
      refSingle: '参考图',
      refConsensus: '共性均值',
      matchModeAria: '色彩对齐模式',
      modeTonal: '影调三区',
      modeTonalTitle: '自然对齐明度与暗/中/亮三区色偏（快捷键 1）',
      modePalette: '色板重构',
      modePaletteTitle: '提取主色板定向重构色系并保护指定原色（快捷键 2）',
      modePaletteFromConsensusTitle: '点击切换至色板重构（将自动使用参考图色板）',
      holdCompareAria: '按住查看原图',
      holdCompareTitle: '按住查看原图（快捷键 Space 或 \\）',
      holdCompareActive: '原图对比中',
      holdCompareIdle: '按住看原图',
      bgLabel: '底色',
      bgTitle: '海报底色预览',
      bgCustom: '自定义海报底色',
      bgToggleAria: '切换海报底色',
      bgPresets: {
        '#0c0c0c': '纯黑海报底',
        '#121212': '暗灰海报底',
        '#7f7f7f': '18% 中灰',
        '#efeae2': '纸白米色',
        '#ffffff': '纯白海报底',
      },
      exportCubeAria: '导出当前选中图的 3D LUT (.cube)',
      exportCubeTitle: '导出当前选中图的标准 33 点 .cube 3D LUT',
      exportImages: '导出原图',
      exportImagesTitle: '批量导出原分辨率图片',
      exportImagesDisabledTitle: '请至少保留 1 张参与导出的图片',
      helpAria: '使用教程与快捷键',
      helpTitle: '使用教程、快捷键与重新引导 (Shift + ?)',
      toggleInspectorClose: '收起调色面板',
      toggleInspectorOpen: '展开调色面板',
      langToggleTitle: '切换界面语言 (中文 / English)',
    },
    stage: {
      dropTitle: '松开即可无损导入多张海报素材',
      dropSub: '纯本地解码 · 保持原始分辨率与透明 PNG 透明通道',
      emptyTitle: '多图海报无损色彩统一工作台',
      emptyDesc:
        '通过纯数学 3D 色彩映射对齐多张不同光源照片的明暗反差、环境色偏与主色系。不做 AI 重绘，100% 保留高频文字清晰度与透明 PNG 抠图边缘。',
      pipelineSteps: ['01 曝光与白平衡', '02 影调 / 色板对齐', '03 全局风格定调', '04 无损原图导出'],
      pickOrDrop: '选择或拖入多张图片',
      loadDemo: '载入 6 张多场景测试集',
      loadingDemo: '正在生成测试素材…',
      emptyFooter:
        '纯本地离线处理 · 支持 PNG / JPG / WebP · 快捷键：Space 对比原图 · 1/2 切模式 · 双击聚焦卷帘',
      cardRefAria: '（参考图）',
      cardSelectedAria: '（已选中）',
      setAsRef: '设为画布参考图',
      holdCardOriginal: '按住查看此图原图',
      focusCompare: '聚焦卷帘对比（或双击）',
      exportSingle: '导出此图原分辨率',
      excludeMatch: '点击排除匹配与批量导出',
      includeMatch: '重新纳入匹配与导出',
      removeImage: '移除图片',
      confirmRemove: '确认移除?',
      moreActions: '更多操作',
      exportCardCube: '导出此图 .cube 滤镜',
      resetCardGrading: '重置此图微调',
      layoutMasonry: '智能瀑布流（零空隙）',
      layoutUniform: '等宽对齐网格',
      layoutJustified: '等高自适应行（精确比例）',
      columns: '列数',
      gap: '间距',
      checkerOn: '棋盘格',
      checkerOff: '透海报底',
      checkerOnTitle: '透明底显示棋盘格（点击切换为直接透出海报底色）',
      checkerOffTitle: '透明底直接透出海报底色（点击开启棋盘格检查）',
      cardCountHint: (n) => `${n} 张 · 拖拽可换位`,
      shelfLabel: (n) => `已搁置 ${n}`,
      shelfTitle: '已排除 / 搁置素材',
      shelfSubtitle: '不参与海报排版与批量导出，仍可设为参考图或随时放回',
      shelfEmptyAllTitle: '全部图片均已移入搁置栈',
      shelfEmptyAllDesc: '从下方搁置栈放回需要参与排版的图片，或一键全部恢复。',
      restoreAll: '全部放回画布',
      restoreToStage: '放回画布',
      parkedRefSub: '仅作参考 · 不占画布 · 不导出',
      parkedRefPillTitle: (name) => `当前参考图（已搁置）：${name} — 点击查看对比`,
    },
    inspector: {
      noSelection: '未选择图片',
      stageTabsAria: '调色阶段切换',
      tabStage1: '① 预处理',
      tabStage2: '② 色彩统一',
      tabStage3: '③ 全局定调',
      stage1Empty: '导入并在画布点击选中任意图片后，即可进行单图预处理。',
      stage1Title: '单图基准校正（作用于当前选中图）',
      autoPreNorm: '自动预拉齐',
      autoPreNormDesc: '轻度自动纠正严重偏色与过暗/过灰曝光，保留主体氛围',
      exposure: '曝光补偿',
      exposureTip: '线性光圈曝光调整（EV）',
      blacks: '暗部黑位',
      blacksTip: '平滑调整画面最暗部端点',
      whites: '亮部白位',
      whitesTip: '平滑调整画面高光端点',
      wbTemp: '白平衡 · 色温',
      wbTempTip: '基于线性 LMS 光谱缩放，校正偏蓝/偏黄同时保护高光纯白',
      wbTint: '白平衡 · 色调',
      wbTintTip: '校正荧光灯偏绿或偏品红',
      applyStage1All: '将当前单图预处理应用到全部图片',
      stage2Empty: '先导入多张图片或载入测试集，再调节色彩统一参数。',
      selectedIsRefHint:
        '当前选中图是参考基准（REF），它本身保持原色，调整下方参数将驱动其余目标图向它对齐。',
      tonalTitle: '影调三区自然对齐',
      lumaAlign: '明度与反差对齐',
      lumaAlignTip: '单调平滑曲线（PCHIP）对齐暗/中/亮位，带防过曝护栏',
      shadowTint: '暗部环境色对齐',
      shadowTintTip: '将阴影区的冷暖色偏拉向参考基准，纯黑文字自动保护',
      midtoneTint: '中间调色偏对齐',
      midtoneTintTip: '温和统一主体肤色与中性区域的色温基调',
      highlightTint: '亮部高光色对齐',
      highlightTintTip: '统一高光氛围色，纯白背景自动保护不染脏',
      chromaCeiling: '高饱和度上限压齐',
      chromaCeilingTip: '只柔和压缩过艳的荧光色，不强行拉爆低饱和照片',
      huePull: '色相主轴收束',
      huePullTip: '将杂乱撞色轻度旋向参考图主色轴（Soft OKLab MKL）',
      paletteTitle: '主色板定向重构',
      swatchCount: '提取主色数量',
      swatchCountTip: '加权聚类提取的代表色块数量（3–8 色）',
      swatchCountUnit: (n) => `${n} 色`,
      paletteStrength: '色系重构强度',
      paletteStrengthTip: '控制向目标色板靠拢的整体幅度',
      preLuma: '前置明度对齐',
      preLumaTip: '在重映射色系前先对齐明暗结构',
      smoothness: '色彩过渡平滑度',
      smoothnessTip: '值越大过渡越柔和自然，值越小越精准贴近目标色块（3D TPS 正则项 λ）',
      lockNeutral: '锁定黑/白/中性灰轴',
      lockNeutralDesc: '防止灰卡、纯白纸底与中性文字出现偏色',
      chromaOnly: '仅迁移色相与饱和度',
      chromaOnlyDesc: '完全保持原图明暗层次不变',
      swatchRefDisabledReason:
        '当前选中的是参考图（REF）。点击画布中任意其他目标图，即可单独编辑或锁定其肤色/品牌色块映射。',
      perImageStrengthTitle: '单图对齐强度覆盖',
      restoreGlobalStrength: '恢复跟随全局',
      followGlobalStrength: '跟随全局强度',
      customImageStrength: '当前单图自定义倍率',
      stage3Empty: '先导入图片后，在此叠加统一的全局海报风格定调。',
      stage3Title: '全局风格定调（同步作用于全部图片）',
      resetGlobal: '重置全局',
      globalTemp: '全局色温（冷 / 暖）',
      globalTint: '全局色调（绿 / 品红）',
      globalContrast: '全局对比度',
      globalContrastTip: '围绕中灰的平滑 S 曲线反差调节',
      globalSaturation: '全局饱和度',
      globalSaturationTip: '保明度感知色度缩放',
      matteFade: '暗部雾感抬升（Matte / Fade）',
      matteFadeTip: '柔和抬高黑位底色，快速统一不同材质照片的暗部质感',
      splitToning: '双色调氛围（Split Toning）',
      splitShadow: '暗部倾向色',
      splitHighlight: '亮部倾向色',
      hueLabel: '色相',
      strengthLabel: '注入强度',
      loadPreset: '载入预设',
      savePreset: '保存预设',
    },
    diagnostic: {
      empty: '导入并选中图片后，在此实时对照参考影调与主色板',
      reanalyzing: '重算统计',
      metricsTooltip: '暗/中/亮明度分位 (2%/50%/98%) 与高饱和度分位 (90%)',
      lumaPrefix: '影调',
      satPrefix: '饱和',
      histogramAria: '明度分布对比波形',
      srcShort: '当前',
      refShort: '参考',
    },
    swatchMapper: {
      empty: '需要指定一张画布参考图或导入外部参考图，以自动提取并配对主色块。',
      title: '主色块映射（锁图标可保护肤色/品牌色）',
      resetPairing: '重置配对',
      resetPairingTitle: '恢复自动最优配对',
      sourceTip: (hex) => `原图主色 ${hex}`,
      targetLockedTip: '已锁定为原色（解锁可恢复原目标色）',
      targetPickTip: '点击切换参考色或自定义目标色',
      pinTip: '锁定原色（保护肤色/品牌色不变）',
      unpinTip: '解锁并恢复原目标色',
      muteTip: '停用此色块映射',
      unmuteTip: '重新启用此色块映射',
      refColors: '参考色:',
      mapToRefTip: (hex) => `映射到参考色 ${hex}`,
      customColorTitle: '自定义目标色',
    },
    focusModal: {
      dialogAria: (name) => `聚焦对比视图：${name}`,
      viewModeAria: '聚焦视图模式',
      splitTab: '卷帘对比 (原图 / 调色)',
      sideBySideTab: '与参考图并排',
      sideBySideDisabledTip: '当前图即参考图，无法与自身并排对比',
      sideBySideTip: '与参考图并排对照',
      exportCube: '导出 .cube',
      exportOriginal: '导出原图',
      closeAria: '关闭聚焦对比视图',
      prevAria: '查看上一张图片',
      nextAria: '查看下一张图片',
      curtainAria: '卷帘对比分隔线',
      beforeBadge: '原图 BEFORE',
      afterBadge: '统一后 AFTER',
      refLabel: (name) => `参考图 REF · ${name}`,
      afterLabel: (name) => `当前图 AFTER · ${name}`,
    },
    exportModal: {
      title: '批量导出原分辨率图片',
      subtitle: (count, alpha) => `共 ${count} 张参与导出的原图（含 ${alpha} 张透明 PNG 抠图）`,
      closeAria: '关闭导出弹窗',
      zeroImagesWarn: '当前没有勾选参与导出的图片，请先在画布卡片上启用至少 1 张图片。',
      destinationLabel: '导出方式',
      destDirectory: '直写本地文件夹',
      destDirectoryDesc: '选择目录逐张无损直存，无需解压',
      destDirectoryUnsupported: '当前浏览器不支持目录直写，请用 ZIP',
      destZip: '打包为 ZIP 下载',
      destZipDesc: '零压缩高速归档，全浏览器通用',
      formatLabel: '输出格式',
      formatAuto: '智能保持',
      formatPng: 'PNG 无损',
      formatJpeg: 'JPEG',
      formatWebp: 'WebP',
      jpegAlphaWarn: '注意：JPEG 不支持透明通道，透明底图片建议选择「智能保持」或「PNG 无损」。',
      qualityLabel: '有损格式编码质量（JPEG / WebP）',
      suffixLabel: '文件名后缀',
      guaranteeWeb:
        '后台独立线程串行解码原始分辨率，使用 Float32 3D LUT 直通变换 RGB，100% 保持原图清晰度与透明 PNG 无损透传。',
      guaranteeMyGo:
        '桌面端直连 Go 多核并发原生引擎解码原图并应用 Float32 33³ 3D LUT，零 Base64 内存膨胀，100% 保持清晰度与透明 PNG 无损透传。',
      startExport: '开始无损导出',
      exporting: '正在导出…',
    },
    confirmClear: {
      title: (count) => `清空全部 ${count} 张图片？`,
      desc: '将移除画布中的所有素材及当前调色历史记录，此操作不可撤销。如需保留调色风格，可先在右侧面板底部保存预设。',
      confirm: '确认清空画布',
    },
    onboarding: {
      welcomeTitle: '欢迎来到 ChromaGrid',
      welcomeDescPre: '这是专为多图海报拼贴设计的纯数学无损色彩统一工作台。需要花 ',
      welcomeDuration: '60 秒',
      welcomeDescPost: '，让我用一组真实素材带你走一遍核心工作流吗？',
      card1Title: '双模式对齐',
      card1Sub: '影调三区 & 色板',
      card2Title: '零延迟对比',
      card2Sub: 'Space & 卷帘视图',
      card3Title: '原图无损出',
      card3Sub: '直写目录 / .cube',
      startWithDemo: '开始交互式引导（自动载入 6 张演示图）',
      startTour: '开始 5 步交互式引导',
      preparingDemo: '正在准备演示素材…',
      decline: '不用了，我自己探索',
      helpHintPre: '随时可点击顶部右上角 ',
      helpHintMid: ' 图标（或按 ',
      helpHintPost: '）重新查看引导与快捷键。',
      tipPrefix: '技巧:',
      finishBtn: '开始创作',
      exitAria: '退出引导',
      steps: [
        {
          id: 'stage',
          title: '海报语境画布与参考基准',
          subtitle: 'Step 1 / 5',
          body: '带金色 REF 徽标的图片是整组海报的色彩基准。点击任意卡片可星标切换参考图、拖拽卡片换位检查相邻色差，并在左下角切换零空隙瀑布流/网格与透明棋盘格。',
          tip: '双击任意图片卡片，可随时进入大图卷帘对照视图。',
        },
        {
          id: 'modes',
          title: '双核心模式 + 外部参考 & 共性均值',
          subtitle: 'Step 2 / 5',
          body: '「影调三区」最适合异源照片自然融合不毁肤色；「色板重构」可定向改写主色系并逐块锁定肤色；也支持「外部参考」独立剧照或无参考图的「共性均值」。',
          tip: '键盘按 1 / 2 可瞬时在两种核心引擎间切换。',
        },
        {
          id: 'inspector',
          title: '三段式调色与实时微诊断',
          subtitle: 'Step 3 / 5',
          body: '严格按「① 预处理 → ② 色彩统一 → ③ 全局定调」推进。顶部微诊断条实时对比当前图与参考图的影调波形与 5 色主色板，一眼定位色差来源。',
          tip: '双击任意滑块可瞬时归零，Shift 拖动精细微调，Ctrl/Cmd + Z 随时撤销。',
        },
        {
          id: 'compare',
          title: '0ms 原图对比与海报底色',
          subtitle: 'Step 4 / 5',
          body: '按住「看原图」按钮或键盘 Space / \\ 键，以零延迟硬切比对调色前后差异（严禁淡入淡出干扰色准）。右侧可随时切换黑/灰/米白/自定义海报底色。',
          tip: '透明底 PNG 抠图会自动隔离透明像素，贴合任意海报底色零白边。',
        },
        {
          id: 'export',
          title: '原分辨率无损直出 & .cube LUT',
          subtitle: 'Step 5 / 5',
          body: '点击「导出原图」即可解码原始分辨率直写本地文件夹或打包 ZIP（桌面端走 Go 多核并发加速）；也可导出标准 33 点 .cube 3D LUT 进 PS / DaVinci。',
          tip: '随时可点击右上角 ? 图标重新查看快捷键或重开本引导。',
        },
      ],
    },
    helpModal: {
      title: '使用指南与快捷键速查',
      subtitle: 'ChromaGrid · 纯数学 Float32 OKLab 无损色彩统一工作台',
      closeAria: '关闭帮助窗口',
      tourBannerTitle: '交互式分步引导（60 秒上手）',
      tourBannerDesc: '聚光灯高亮实操演示参考基准、双模式切换、肤色锁定与无损导出。',
      restartTour: '重新开始引导',
      workflowTitle: '推荐调色工作流',
      workflows: [
        {
          title: '① 选基准 & 单图预处理',
          desc: '星标指定画布参考图、导入「外部参考」剧照，或切「共性均值」；对极端偏色/欠曝单图先开「自动预拉齐」。',
        },
        {
          title: '② 选模式做色彩统一',
          desc: '自然融入用「影调三区」；需统一主色系或锁肤色时切「色板重构」点击锁图标（Pin）。',
        },
        {
          title: '③ 全局定调统一氛围',
          desc: '在「③ 全局定调」微调冷暖、黑位抬升与双色调，所有图片 60fps 实时同步。',
        },
        {
          title: '④ 原图直出或 .cube LUT',
          desc: '支持直写本地文件夹、打包 ZIP 或导出标准 33 点 3D LUT 进 PS / DaVinci。',
        },
      ],
      shortcutsTitle: '常用快捷键',
      shortcuts: [
        { keys: 'Space / \\', desc: '按住 0ms 硬切对比原图' },
        { keys: '1 / 2', desc: '快速切换「影调三区」/「色板重构」' },
        { keys: '← / →', desc: '在画布图片或聚焦视图中切换图片' },
        { keys: '双击图片', desc: '进入单图聚焦卷帘 & 参考图并排对照' },
        { keys: '双击滑块', desc: '瞬时将当前参数重置为默认值' },
        { keys: 'Shift + 拖动', desc: '开启 0.25x 精细微调阻尼' },
        { keys: 'Ctrl / ⌘ + Z', desc: '撤销（加 Shift 重做，支持 50 步）' },
        { keys: 'Shift + ?', desc: '随时打开本使用说明与快捷键速查' },
      ],
      privacyNote: '100% 本地离线运算，零图片上传；所有变换为确定性色彩空间映射，无 AI 重绘模糊。',
    },
    status: {
      exportingProgress: (current, total) => `正在导出 ${current}/${total}`,
      importingProgress: (current, total) => `正在导入 ${current}/${total}`,
    },
    toasts: {
      undone: '已撤销上一步操作',
      redone: '已重做操作',
      undoAction: '撤销',
      cardReset: (name) => `已重置 ${name} 的单图微调`,
      noValidImages: '未检测到有效图片文件（支持 PNG / JPG / WebP）',
      decodeFailed: '图片解码失败，请检查文件是否损坏',
      importedPartial: (ok, failed) => `已导入 ${ok} 张图片，${failed} 个文件跳过或无法读取`,
      importedOk: (ok) => `已导入 ${ok} 张图片`,
      pastedOk: (ok) => `已从剪贴板粘贴 ${ok} 张图片`,
      duplicatesSkipped: (count) => `已跳过 ${count} 张已在画布中的重复图片`,
      demoLoaded: '已载入 6 张多场景海报测试图（含透明 PNG 抠图）',
      removed: (name) => `已移除 ${name}`,
      cleared: (count) => `已清空 ${count} 张图片`,
      consensusSwitchedTonal: '共性均值模式无单一参考色板，已自动切换为「影调三区」',
      paletteSwitchedSingleRef: '色板重构需要明确参考色板，已自动切换为参考图模式',
      appliedStage1All: '已将单图预处理参数应用至全部图片',
      presetSaved: '已保存色彩参数预设 JSON',
      presetLoaded: (name) => `已载入预设：${name}`,
      presetError: (msg) => `预设解析失败：${msg}`,
      selectImageFirst: '请先导入并选中一张图片',
      cubeExported: (name) => `已导出 33 点 3D LUT：${name}`,
      singleExported: (name, w, h) => `已导出原图：${name} (${w}×${h})`,
      exportFailed: (msg) => `导出失败：${msg}`,
      noIncludedImages: '没有勾选参与导出的图片',
      exportCancelled: '已取消导出',
      batchExportedDir: (count, dir, nativeFast) =>
        nativeFast
          ? `Go 原生并发引擎已直写 ${count} 张原图到「${dir}」`
          : `已直写 ${count} 张原分辨率图到目录「${dir}」`,
      batchExportedZip: (count, zip) => `已打包导出 ${count} 张原图至 ${zip}`,
      batchExportFailed: (msg) => `批量导出失败：${msg}`,
      declineHint: '随时点击右上角「?」图标（或按 Shift + ?）查看教程与重开引导',
      tourCompleted: '引导完成！随时可通过右上角「?」查看快捷键或重播引导',
      shelvedImage: (name) => `已移入底部搁置栈：${name}`,
      shelvedAsRef: (name) => `已移出画布，仍作为色彩参考：${name}`,
      restoredImage: (name) => `已放回画布：${name}`,
      restoredAllExcluded: (count) => `已将 ${count} 张搁置图片全部放回画布`,
    },
    nativeDialogs: {
      pickExportDirTitle: '选择无损原图导出目录',
      pickExportDirBtn: '导出到此目录',
      pickImportImagesTitle: '选择要导入的海报素材图片',
      pickImportImagesBtn: '导入所选图片',
      saveFileTitle: '保存文件',
    },
  },
  en: {
    brandSubtitle: 'Lossless Color Studio',
    common: {
      cancel: 'Cancel',
      reset: 'Reset',
      close: 'Close',
      skip: 'Skip',
      prev: 'Back',
      next: 'Next',
      done: 'Done',
      custom: 'Pick',
      current: 'Current',
      reference: 'Reference',
      original: 'Original',
      after: 'Graded',
      locked: 'LOCKED',
      excluded: 'Excluded',
      alphaTag: 'ALPHA',
      refBadge: 'REF',
      consensus: 'Consensus',
      refOnly: 'Ref Only',
    },
    header: {
      importImages: 'Import',
      importing: 'Importing…',
      undo: 'Undo',
      undoTitle: 'Undo (Ctrl/Cmd + Z)',
      redo: 'Redo',
      redoTitle: 'Redo (Ctrl/Cmd + Shift + Z)',
      clearAllAria: 'Clear all images',
      clearAllTitle: 'Clear canvas (confirmation required)',
      refSourceAria: 'Reference Source',
      refSingle: 'Reference',
      refConsensus: 'Consensus',
      matchModeAria: 'Color Match Engine',
      modeTonal: 'Tonal-Zone',
      modeTonalTitle: 'Natural lightness & 3-zone tint harmonization (Key 1)',
      modePalette: 'Palette TPS',
      modePaletteTitle: 'Weighted palette refactoring with per-swatch Pin protection (Key 2)',
      modePaletteFromConsensusTitle: 'Switch to Palette TPS (auto-selects reference palette)',
      holdCompareAria: 'Hold to compare original',
      holdCompareTitle: 'Hold to view originals at 0ms latency (Space or \\)',
      holdCompareActive: 'Viewing Originals',
      holdCompareIdle: 'Hold Original',
      bgLabel: 'BG',
      bgTitle: 'Poster background preview',
      bgCustom: 'Custom poster background hex',
      bgToggleAria: 'Toggle poster background color',
      bgPresets: {
        '#0c0c0c': 'Pure Black Poster BG',
        '#121212': 'Dark Charcoal Poster BG',
        '#7f7f7f': '18% Neutral Gray',
        '#efeae2': 'Warm Paper Cream',
        '#ffffff': 'Pure White Poster BG',
      },
      exportCubeAria: 'Export selected 3D LUT (.cube)',
      exportCubeTitle: 'Export standard 33-point Adobe .cube 3D LUT for selected image',
      exportImages: 'Export',
      exportImagesTitle: 'Batch export full-resolution graded images',
      exportImagesDisabledTitle: 'Include at least 1 image for export',
      helpAria: 'Guide & Shortcuts',
      helpTitle: 'Workflow guide, keyboard shortcuts & tour (Shift + ?)',
      toggleInspectorClose: 'Hide inspector panel',
      toggleInspectorOpen: 'Show inspector panel',
      langToggleTitle: 'Switch UI language (English / 中文)',
    },
    stage: {
      dropTitle: 'Drop images to import losslessly',
      dropSub: '100% local decode · Original resolution & straight-alpha PNG preserved',
      emptyTitle: 'Lossless Multi-Image Color Harmonization Studio',
      emptyDesc:
        'Align contrast, shadow/highlight color casts, and palettes across heterogeneous poster photos using deterministic Float32 OKLab 3D LUTs. Zero AI redrawing — 100% razor-sharp text & clean PNG cutouts.',
      pipelineSteps: ['01 Exposure & WB', '02 Tonal / Palette', '03 Master Grade', '04 Lossless Export'],
      pickOrDrop: 'Choose or Drop Images',
      loadDemo: 'Load 6-Image Demo Pack',
      loadingDemo: 'Generating demo assets…',
      emptyFooter:
        '100% offline · PNG / JPG / WebP · Shortcuts: Hold Space to compare · 1/2 switch mode · Double-click for split view',
      cardRefAria: ' (Reference)',
      cardSelectedAria: ' (Selected)',
      setAsRef: 'Set as canvas reference',
      holdCardOriginal: 'Hold to view original',
      focusCompare: 'Focus split compare (or double-click)',
      exportSingle: 'Export full-res image',
      excludeMatch: 'Exclude from match & batch export',
      includeMatch: 'Re-include in match & export',
      removeImage: 'Remove image',
      confirmRemove: 'Confirm?',
      moreActions: 'More actions',
      exportCardCube: 'Export .cube LUT',
      resetCardGrading: 'Reset card adjustments',
      layoutMasonry: 'Smart Masonry',
      layoutUniform: 'Uniform Grid',
      layoutJustified: 'Justified Rows (Exact Aspect)',
      columns: 'Cols',
      gap: 'Gap',
      checkerOn: 'Checker',
      checkerOff: 'Poster BG',
      checkerOnTitle: 'Showing alpha checkerboard (click to blend onto poster BG)',
      checkerOffTitle: 'Blending alpha onto poster BG (click for checkerboard)',
      cardCountHint: (n) => `${n} items · Drag to reorder`,
      shelfLabel: (n) => `Shelved ${n}`,
      shelfTitle: 'Excluded / Shelved Assets',
      shelfSubtitle: 'Off-grid and skipped during batch export — still usable as Reference anytime',
      shelfEmptyAllTitle: 'All images are currently shelved',
      shelfEmptyAllDesc: 'Restore images from the shelf below or bring everything back to the canvas.',
      restoreAll: 'Restore All to Canvas',
      restoreToStage: 'Restore to Canvas',
      parkedRefSub: 'Ref Only · Off-grid · Not exported',
      parkedRefPillTitle: (name) => `Active Reference (Shelved): ${name} — Click to inspect`,
    },
    inspector: {
      noSelection: 'No image selected',
      stageTabsAria: 'Grading Pipeline Stage',
      tabStage1: '① Pre-Norm',
      tabStage2: '② Harmonize',
      tabStage3: '③ Master',
      stage1Empty: 'Import and select any image on the canvas to adjust per-image pre-normalization.',
      stage1Title: 'Per-Image Pre-Normalize (Selected)',
      autoPreNorm: 'Auto Pre-Normalize',
      autoPreNormDesc: 'Gentle 50% LMS gray-world & bounded 1%/99% tonal pre-alignment',
      exposure: 'Exposure',
      exposureTip: 'Linear-light EV exposure compensation',
      blacks: 'Blacks',
      blacksTip: 'Smooth OKLab shadow floor remapping',
      whites: 'Whites',
      whitesTip: 'Smooth OKLab highlight ceiling remapping',
      wbTemp: 'White Balance · Temp',
      wbTempTip: 'Linear LMS Von Kries diagonal scaling preserving neutral highlights',
      wbTint: 'White Balance · Tint',
      wbTintTip: 'Corrects fluorescent green / magenta casts',
      applyStage1All: 'Apply Pre-Normalize to All Images',
      stage2Empty: 'Import multiple images or load the demo pack to harmonize colors.',
      selectedIsRefHint:
        'This image is the active Reference (REF). It passes through Stage 2 unchanged while driving all target images.',
      tonalTitle: 'Natural Tonal-Zone Alignment',
      lumaAlign: 'Lightness & Contrast',
      lumaAlignTip: 'Monotone PCHIP spline aligning L02/L50/L98 with [0.65, 1.5] slope guardrails',
      shadowTint: 'Shadow Cast Alignment',
      shadowTintTip: 'Matches shadow ambient cast with pure-black text roll-off protection',
      midtoneTint: 'Midtone Cast Alignment',
      midtoneTintTip: 'Gently harmonizes midtone & skin ambient temperature',
      highlightTint: 'Highlight Cast Alignment',
      highlightTintTip: 'Matches highlight tint while keeping pure white backgrounds clean',
      chromaCeiling: 'Chroma Ceiling',
      chromaCeilingTip: 'One-way soft compression of oversaturated neons without boosting muted photos',
      huePull: 'Hue Axis Convergence',
      huePullTip: 'Soft OKLab 2D MKL covariance rotation pulling clashing hues toward reference axes',
      paletteTitle: 'Weighted Palette Refactoring',
      swatchCount: 'Palette Swatches (K)',
      swatchCountTip: 'Number of area-attenuated K-Means++ clusters (3–8)',
      swatchCountUnit: (n) => `${n} colors`,
      paletteStrength: 'Refactor Strength',
      paletteStrengthTip: 'Overall blend strength of 3D TPS palette mapping',
      preLuma: 'Pre-Luma Alignment',
      preLumaTip: 'Align lightness structure before remapping palette hues',
      smoothness: 'Transition Smoothness',
      smoothnessTip: 'Higher = smoother gradients; lower = tighter swatch accuracy (3D TPS λ)',
      lockNeutral: 'Lock Neutral Gray Axis',
      lockNeutralDesc: 'Prevents color drift on neutral grays, paper whites, and typography',
      chromaOnly: 'Chroma Only (Preserve Luma)',
      chromaOnlyDesc: 'Transfers hue & saturation only, keeping original luminance intact',
      swatchRefDisabledReason:
        'You are viewing the Reference image (REF). Click any target image on the canvas to edit or pin its swatch mappings.',
      perImageStrengthTitle: 'Per-Image Strength Override',
      restoreGlobalStrength: 'Follow Global',
      followGlobalStrength: 'Following Global',
      customImageStrength: 'Custom Per-Image Scale',
      stage3Empty: 'Import images to apply a unified global poster look.',
      stage3Title: 'Global Master Grade (All Images)',
      resetGlobal: 'Reset Global',
      globalTemp: 'Global Temperature',
      globalTint: 'Global Tint',
      globalContrast: 'Global Contrast',
      globalContrastTip: 'Smooth S-curve contrast centered around mid-gray',
      globalSaturation: 'Global Saturation',
      globalSaturationTip: 'Perceptual OKLab chroma scaling',
      matteFade: 'Matte / Black Fade',
      matteFadeTip: 'Smoothly lifts the black floor to unify shadow textures across sources',
      splitToning: 'Split Toning',
      splitShadow: 'Shadow Tint',
      splitHighlight: 'Highlight Tint',
      hueLabel: 'Hue',
      strengthLabel: 'Amount',
      loadPreset: 'Load Preset',
      savePreset: 'Save Preset',
    },
    diagnostic: {
      empty: 'Select an image to compare lightness distribution & dominant swatches against Reference',
      reanalyzing: 'Updating stats',
      metricsTooltip: 'Lightness quantiles (2%/50%/98%) and 90th-percentile chroma',
      lumaPrefix: 'L',
      satPrefix: 'C90',
      histogramAria: 'Lightness distribution comparison chart',
      srcShort: 'SRC',
      refShort: 'REF',
    },
    swatchMapper: {
      empty: 'Select a canvas reference or load an external reference image to pair swatches.',
      title: 'Swatch Mapping (Lock to protect skin / brand colors)',
      resetPairing: 'Reset Pairing',
      resetPairingTitle: 'Restore optimal Hungarian auto-pairing',
      sourceTip: (hex) => `Source dominant color ${hex}`,
      targetLockedTip: 'Pinned to original color (unlock to restore target)',
      targetPickTip: 'Click to pick another reference swatch or custom color',
      pinTip: 'Pin original color (protect skin / brand color)',
      unpinTip: 'Unlock and restore previous target color',
      muteTip: 'Disable this swatch control point',
      unmuteTip: 'Re-enable this swatch control point',
      refColors: 'Ref:',
      mapToRefTip: (hex) => `Map to reference ${hex}`,
      customColorTitle: 'Pick custom target color',
    },
    focusModal: {
      dialogAria: (name) => `Focus Comparison: ${name}`,
      viewModeAria: 'Focus comparison mode',
      splitTab: 'Split Curtain (Before / After)',
      sideBySideTab: 'Side-by-Side vs REF',
      sideBySideDisabledTip: 'Current image is the Reference itself',
      sideBySideTip: 'Compare side-by-side with Reference',
      exportCube: 'Export .cube',
      exportOriginal: 'Export Image',
      closeAria: 'Close focus view',
      prevAria: 'Previous image',
      nextAria: 'Next image',
      curtainAria: 'Before/After split divider',
      beforeBadge: 'BEFORE',
      afterBadge: 'AFTER',
      refLabel: (name) => `REF · ${name}`,
      afterLabel: (name) => `AFTER · ${name}`,
    },
    exportModal: {
      title: 'Batch Export Full-Resolution Images',
      subtitle: (count, alpha) => `${count} included images (${alpha} transparent PNG cutouts)`,
      closeAria: 'Close export dialog',
      zeroImagesWarn: 'No images are currently included. Enable at least 1 card on the canvas first.',
      destinationLabel: 'Destination',
      destDirectory: 'Write Directly to Folder',
      destDirectoryDesc: 'Save full-res files straight to disk without unzipping',
      destDirectoryUnsupported: 'Direct folder write unavailable in this browser — use ZIP',
      destZip: 'Download ZIP Archive',
      destZipDesc: 'Zero-compression store ZIP, works in all browsers',
      formatLabel: 'Output Format',
      formatAuto: 'Smart Auto',
      formatPng: 'Lossless PNG',
      formatJpeg: 'JPEG',
      formatWebp: 'WebP',
      jpegAlphaWarn: 'Note: JPEG drops transparency. Use Smart Auto or Lossless PNG for cutouts.',
      qualityLabel: 'Lossy Quality (JPEG / WebP)',
      suffixLabel: 'Filename Suffix',
      guaranteeWeb:
        'A dedicated Web Worker decodes each original serially and applies Float32 33³ 3D LUT trilinear grading — 100% original resolution and straight-alpha preservation.',
      guaranteeMyGo:
        'Desktop Native Go Multi-Core Engine decodes originals directly from disk with Float32 33³ 3D LUTs — zero Base64 IPC bloat, 100% sharp & lossless alpha.',
      startExport: 'Start Lossless Export',
      exporting: 'Exporting…',
    },
    confirmClear: {
      title: (count) => `Clear all ${count} images?`,
      desc: 'This removes every image and resets undo history. This cannot be undone — save a preset first if you want to keep your grading parameters.',
      confirm: 'Clear Canvas',
    },
    onboarding: {
      welcomeTitle: 'Welcome to ChromaGrid',
      welcomeDescPre:
        'A deterministic, lossless color harmonization studio built for multi-image posters. Want a ',
      welcomeDuration: '60-second',
      welcomeDescPost: ' interactive walkthrough with real sample assets?',
      card1Title: 'Dual Engines',
      card1Sub: 'Tonal-Zone & TPS',
      card2Title: '0ms Compare',
      card2Sub: 'Space & Split View',
      card3Title: 'Lossless Out',
      card3Sub: 'Folder / .cube LUT',
      startWithDemo: 'Start Interactive Tour (Loads 6 Demo Assets)',
      startTour: 'Start 5-Step Interactive Tour',
      preparingDemo: 'Preparing demo assets…',
      decline: 'No thanks, let me explore',
      helpHintPre: 'Click the top-right ',
      helpHintMid: ' icon (or press ',
      helpHintPost: ') anytime for shortcuts or to replay this tour.',
      tipPrefix: 'Tip:',
      finishBtn: 'Start Creating',
      exitAria: 'Close tour',
      steps: [
        {
          id: 'stage',
          title: 'Poster Canvas & Reference Anchor',
          subtitle: 'Step 1 / 5',
          body: 'The gold REF badge marks your color anchor. Select or hover any card to star a new reference, drag cards to reorder neighbors, and switch zero-gap Masonry/Grid or alpha checkerboard below.',
          tip: 'Double-click any card to inspect Before/After in the Focus Split View.',
        },
        {
          id: 'modes',
          title: 'Dual Engines, External Ref & Consensus',
          subtitle: 'Step 2 / 5',
          body: 'Use Tonal-Zone for natural photo blending without breaking skin tones; use Palette TPS to refactor dominant hues and pin brand/skin colors; or pick External Ref / Consensus when needed.',
          tip: 'Press keys 1 / 2 to toggle between engines instantly.',
        },
        {
          id: 'inspector',
          title: '3-Stage Inspector & Live Diagnostics',
          subtitle: 'Step 3 / 5',
          body: 'Work cleanly from ① Pre-Norm → ② Harmonize → ③ Master. The top diagnostic strip compares lightness curves and 5-color palettes live so you never grade blind.',
          tip: 'Double-click any slider to reset, hold Shift for fine tuning, Ctrl/Cmd + Z to undo.',
        },
        {
          id: 'compare',
          title: '0ms Original Cut & Poster Backgrounds',
          subtitle: 'Step 4 / 5',
          body: 'Hold the Original button or Space / \\ for a strict 0ms hard cut (zero crossfade bias). Switch between black, neutral gray, cream, white, or custom poster backgrounds.',
          tip: 'Transparent PNG cutouts isolate alpha automatically — zero fringe on any background.',
        },
        {
          id: 'export',
          title: 'Full-Res Lossless Export & .cube LUT',
          subtitle: 'Step 5 / 5',
          body: 'Export full original resolution directly to a folder or ZIP (accelerated by native multi-core Go on desktop), or export a standard 33³ .cube 3D LUT for Photoshop & DaVinci.',
          tip: 'Click ? in the top-right corner anytime for shortcuts or to replay this tour.',
        },
      ],
    },
    helpModal: {
      title: 'Workflow Guide & Keyboard Shortcuts',
      subtitle: 'ChromaGrid · Deterministic Float32 OKLab Color Harmonizer',
      closeAria: 'Close help dialog',
      tourBannerTitle: 'Interactive Spotlight Tour (60s)',
      tourBannerDesc: 'Guided walkthrough of reference anchors, dual engines, swatch pinning & export.',
      restartTour: 'Replay Tour',
      workflowTitle: 'Recommended 4-Stage Workflow',
      workflows: [
        {
          title: '① Choose Reference & Pre-Normalize',
          desc: 'Star a canvas REF, load an off-grid External Ref, or choose Consensus; use Auto Pre-Normalize for severely off-cast inputs.',
        },
        {
          title: '② Harmonize via Tonal-Zone or Palette TPS',
          desc: 'Use Tonal-Zone for natural matching; switch to Palette TPS and click Lock (Pin) to protect skin tones or logos.',
        },
        {
          title: '③ Master Grade Globally',
          desc: 'Dial unified temperature, matte black fade, and split toning in ③ Master at 60fps across all images.',
        },
        {
          title: '④ Lossless Full-Res or .cube Export',
          desc: 'Write originals straight to a local folder, ZIP archive, or export a 33-point .cube 3D LUT.',
        },
      ],
      shortcutsTitle: 'Keyboard Shortcuts',
      shortcuts: [
        { keys: 'Space / \\', desc: 'Hold for 0ms hard-cut original compare' },
        { keys: '1 / 2', desc: 'Switch Tonal-Zone / Palette TPS' },
        { keys: '← / →', desc: 'Navigate cards or Focus View images' },
        { keys: 'Double-click Card', desc: 'Open Focus Split & Side-by-Side View' },
        { keys: 'Double-click Slider', desc: 'Reset slider to default value' },
        { keys: 'Shift + Drag', desc: '0.25× fine-precision slider adjustment' },
        { keys: 'Ctrl / ⌘ + Z', desc: 'Undo (add Shift to Redo, 50-step stack)' },
        { keys: 'Shift + ?', desc: 'Open this guide & shortcuts overlay' },
      ],
      privacyNote: '100% local & offline. Zero cloud uploads, zero AI pixel redrawing.',
    },
    status: {
      exportingProgress: (current, total) => `Exporting ${current}/${total}`,
      importingProgress: (current, total) => `Importing ${current}/${total}`,
    },
    toasts: {
      undone: 'Undid last change',
      redone: 'Redid change',
      undoAction: 'Undo',
      cardReset: (name) => `Reset adjustments for ${name}`,
      noValidImages: 'No valid image files found (PNG / JPG / WebP supported)',
      decodeFailed: 'Failed to decode images — please check file integrity',
      importedPartial: (ok, failed) => `Imported ${ok} images (${failed} skipped or unreadable)`,
      importedOk: (ok) => `Imported ${ok} images`,
      pastedOk: (ok) => `Pasted ${ok} image${ok > 1 ? 's' : ''} from clipboard`,
      duplicatesSkipped: (count) => `Skipped ${count} already-imported image${count > 1 ? 's' : ''}`,
      demoLoaded: 'Loaded 6 multi-scene demo assets (including transparent PNG cutout)',
      removed: (name) => `Removed ${name}`,
      cleared: (count) => `Cleared ${count} images`,
      consensusSwitchedTonal: 'Consensus uses Tonal-Zone alignment — switched automatically',
      paletteSwitchedSingleRef: 'Palette TPS needs a reference palette — switched to Reference mode',
      appliedStage1All: 'Applied Pre-Normalize settings to all images',
      presetSaved: 'Saved grading preset JSON',
      presetLoaded: (name) => `Loaded preset: ${name}`,
      presetError: (msg) => `Failed to parse preset: ${msg}`,
      selectImageFirst: 'Import and select an image first',
      cubeExported: (name) => `Exported 33³ 3D LUT: ${name}`,
      singleExported: (name, w, h) => `Exported original: ${name} (${w}×${h})`,
      exportFailed: (msg) => `Export failed: ${msg}`,
      noIncludedImages: 'No images are included for export',
      exportCancelled: 'Export cancelled',
      batchExportedDir: (count, dir, nativeFast) =>
        nativeFast
          ? `Native Go engine exported ${count} full-res images to "${dir}"`
          : `Exported ${count} full-res images to "${dir}"`,
      batchExportedZip: (count, zip) => `Exported ${count} full-res images to ${zip}`,
      batchExportFailed: (msg) => `Batch export failed: ${msg}`,
      declineHint: 'Click the top-right "?" icon (or press Shift + ?) anytime for the guide & tour',
      tourCompleted: 'Tour complete! Click "?" anytime to view shortcuts or replay.',
      shelvedImage: (name) => `Moved to shelf: ${name}`,
      shelvedAsRef: (name) => `Moved off-grid (still active as Reference): ${name}`,
      restoredImage: (name) => `Restored to canvas: ${name}`,
      restoredAllExcluded: (count) => `Restored ${count} shelved images to canvas`,
    },
    nativeDialogs: {
      pickExportDirTitle: 'Choose Lossless Export Directory',
      pickExportDirBtn: 'Export Here',
      pickImportImagesTitle: 'Choose Poster Images to Import',
      pickImportImagesBtn: 'Import Selected',
      saveFileTitle: 'Save File',
    },
  },
};
