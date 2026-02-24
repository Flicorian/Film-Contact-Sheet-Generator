#target photoshop
// 胶片索引图自动生成脚本
// 版本：6.4（减少留白优化版）
// 兼容：Photoshop CS6+ (Windows/Mac)

// 照片打印常用尺寸（单位：像素，300PPI）
var canvasSizes = [
    { width: 1050, height: 735, name: "钱包照 (3.5\"×2.5\")" },      // 放大尺寸减少留白
    { width: 1875, height: 1250, name: "6寸 (6\"×4\")" },          // 适度增大
    { width: 2300, height: 1610, name: "8.5\"×5.8\")" },          // 增加密度
    { width: 3180, height: 2610, name: "10.2\"×8.2\")" },         // 减少边缘留白
    { width: 2595, height: 3660, name: "A4 (竖)" },              // 增加可利用空间
    { width: 3465, height: 4910, name: "A3 (竖)" }               // 大尺寸高密度
];

// 胶片格式基础参数 - 减小间距，增大缩略图尺寸以减少留白
var filmFormats = {
    "645": { 
        thumbW: 203, thumbH: 181, spacing: 12, displayName: "6×4.5", aspectRatio: 1.323,
        maxDensity: 55  // 最大容纳数量参考
    },
    "69": { 
        thumbW: 254, thumbH: 191, spacing: 15, displayName: "6×9", aspectRatio: 1.451,
        maxDensity: 48
    },
    "66": { 
        thumbW: 234, thumbH: 249, spacing: 12, displayName: "6×6", aspectRatio: 0.987,
        maxDensity: 36
    },
    "135": { 
        thumbW: 213, thumbH: 199, spacing: 12, displayName: "35mm", aspectRatio: 1.284,
        maxDensity: 78  // 针对39张优化
    },
    "HALF": { 
        thumbW: 193, thumbH: 239, spacing: 10, displayName: "半格", aspectRatio: 0.918,
        maxDensity: 156  // 针对78张优化
    },
    "67": { 
        thumbW: 243, thumbH: 223, spacing: 15, displayName: "6×7", aspectRatio: 1.232,
        maxDensity: 42
    },
    "68": { 
        thumbW: 258, thumbH: 241, spacing: 14, displayName: "6×8", aspectRatio: 1.231,
        maxDensity: 45
    },
    "XPAN": { 
        thumbW: 378, thumbH: 159, spacing: 16, displayName: "宽幅", aspectRatio: 2.452,
        maxDensity: 30
    }
};

// 动态边距函数 - 大幅减小最小边距以减少周边留白
function getTightMargins(canvasWidth, canvasHeight) {
    var smallMin = 36;    // 减半的最小边距
    var mediumMin = 45;   // 中等尺寸最小边距
    var largeMin = 54;    // 大尺寸最小边距
    
    if (canvasWidth <= 1500) return smallMin;
    if (canvasWidth <= 2500) return mediumMin;
    return largeMin;
}

// 计算单元格尺寸函数 - 更激进地减少留白
function computeMaxThumbnailSize(count, aspectRatio, usableWidth, usableHeight, spacing, maxCapacityHint) {
    // 1. 根据目标密度估算初始尺寸
    var targetCells = Math.max(count, Math.min(count * 1.05, maxCapacityHint || count * 1.2));
    
    // 2. 估算最佳列数
    var estimatedCols = Math.floor(Math.sqrt(targetCells * (usableWidth / usableHeight) * aspectRatio));
    estimatedCols = Math.max(2, Math.min(estimatedCols, Math.floor(usableWidth / (spacing * 2))));
    
    // 3. 计算最大可能的单元格宽度
    var maxCellWidth = (usableWidth - (estimatedCols - 1) * spacing) / estimatedCols;
    var maxCellHeight = maxCellWidth / aspectRatio;
    
    // 4. 检查高度限制，如有需要则调整
    var estimatedRows = Math.ceil(count / estimatedCols);
    var neededHeight = estimatedRows * maxCellHeight + (estimatedRows - 1) * spacing;
    
    if (neededHeight > usableHeight) {
        var scaleFactor = usableHeight / neededHeight;
        maxCellWidth *= scaleFactor;
        maxCellHeight *= scaleFactor;
    }
    
    // 5. 尝试略微增加尺寸以提高填充率
    var fillRate = (maxCellWidth * estimatedCols + (estimatedCols - 1) * spacing) / usableWidth *
                  (maxCellHeight * estimatedRows + (estimatedRows - 1) * spacing) / usableHeight;
    
    if (fillRate < 0.85) { // 如果填充率低于85%，增加尺寸
        var increaseFactor = Math.min(1.08, Math.sqrt(0.85 / fillRate));
        maxCellWidth *= increaseFactor;
        maxCellHeight *= increaseFactor;
    }
    
    return {
        cellWidth: maxCellWidth,
        cellHeight: maxCellHeight,
        cols: estimatedCols,
        rows: estimatedRows
    };
}

// 方向选项
var orientationModes = {
    "auto_long": "自动识别（长边为底）",
    "auto_short": "自动识别（短边为底）",
    "keep": "保持原方向",
    "all_horizontal": "全部强制横向",
    "all_vertical": "全部强制竖向"
};

function main() {
    if (parseInt(app.version) < 13) {
        alert("该脚本需要Photoshop CS6或更高版本！");
        return;
    }

    var dialog = createMainDialog();
    if (dialog) {
        dialog.show();
    }
}

function createMainDialog() {
    var dialog = new Window("dialog", "胶片索引图生成器");
    dialog.orientation = "column";
    dialog.alignChildren = "fill";
    dialog.spacing = 12;
    dialog.margins = 16;
    
    dialog.preferredSize.width = 518;
    dialog.preferredSize.height = 572;

    // 标题
    var titleGroup = dialog.add("group");
    titleGroup.orientation = "row";
    titleGroup.alignChildren = "center";
    var titleText = titleGroup.add("statictext", undefined, "胶片索引图生成器 v6.4（低留白版）");
    titleText.alignment = "center";

    var separator = dialog.add("panel");
    separator.alignment = "fill";
    separator.preferredSize.height = 1;

    // 胶片格式选择
    var formatGroup = dialog.add("group");
    formatGroup.orientation = "column";
    formatGroup.spacing = 6;
    
    var formatLabel = formatGroup.add("statictext", undefined, "选择胶片格式：");
    
    var formatPanel = formatGroup.add("panel");
    formatPanel.orientation = "row";
    formatPanel.alignChildren = "left";
    formatPanel.spacing = 8;
    formatPanel.margins = 10;
    
    var formats = [
        { key: "645", label: "6×4.5" },
        { key: "69", label: "6×9" },
        { key: "66", label: "6×6" },
        { key: "135", label: "35mm" },
        { key: "HALF", label: "半格" },
        { key: "67", label: "6×7" },
        { key: "68", label: "6×8" },
        { key: "XPAN", label: "宽幅" }
    ];
    
    var selectedFormat = "HALF";
    
    // 左边列
    var leftCol = formatPanel.add("group");
    leftCol.orientation = "column";
    leftCol.spacing = 8;
    
    for (var i = 0; i < 4; i++) {
        var format = formats[i];
        var btn = leftCol.add("radiobutton", undefined, format.label);
        btn.formatKey = format.key;
        btn.value = (format.key === selectedFormat);
    }
    
    // 右边列
    var rightCol = formatPanel.add("group");
    rightCol.orientation = "column";
    rightCol.spacing = 8;
    
    for (var i = 4; i < 8; i++) {
        var format = formats[i];
        var btn = rightCol.add("radiobutton", undefined, format.label);
        btn.formatKey = format.key;
        btn.value = (format.key === selectedFormat);
    }

    // 方向选择
    var orientationGroup = dialog.add("group");
    orientationGroup.orientation = "row";
    orientationGroup.spacing = 8;
    orientationGroup.alignChildren = "center";
    
    var orientationLabel = orientationGroup.add("statictext", undefined, "照片方向：");
    orientationLabel.preferredSize.width = 90;
    
    var orientationDropdown = orientationGroup.add("dropdownlist", undefined, [
        orientationModes["auto_long"],
        orientationModes["auto_short"],
        orientationModes["keep"],
        orientationModes["all_horizontal"],
        orientationModes["all_vertical"]
    ]);
    orientationDropdown.preferredSize.width = 233;
    orientationDropdown.selection = 1;

    // 画布尺寸选择
    var canvasGroup = dialog.add("group");
    canvasGroup.orientation = "row";
    canvasGroup.spacing = 8;
    canvasGroup.alignChildren = "center";
    
    var canvasLabel = canvasGroup.add("statictext", undefined, "画布尺寸：");
    canvasLabel.preferredSize.width = 90;
    
    var canvasDropdown = canvasGroup.add("dropdownlist", undefined, [
        canvasSizes[0].name,
        canvasSizes[1].name,
        canvasSizes[2].name,
        canvasSizes[3].name,
        canvasSizes[4].name,
        canvasSizes[5].name
    ]);
    canvasDropdown.preferredSize.width = 244;
    canvasDropdown.selection = 1;

    // 文件路径选择
    var inputGroup = dialog.add("group");
    inputGroup.orientation = "row";
    inputGroup.spacing = 8;
    inputGroup.alignChildren = "center";
    
    var inputLabel = inputGroup.add("statictext", undefined, "照片文件夹：");
    inputLabel.preferredSize.width = 100;
    
    var inputField = inputGroup.add("edittext", undefined, "/Volumes/Aldrich/胶片数字化/奥林巴斯PENEEI");
    inputField.preferredSize.width = 316;
    inputField.enabled = false;
    
    var inputBtn = inputGroup.add("button", undefined, "浏览...");
    inputBtn.preferredSize.width = 65;

    // 输出文件夹
    var outputGroup = dialog.add("group");
    outputGroup.orientation = "row";
    outputGroup.spacing = 8;
    outputGroup.alignChildren = "center";
    
    var outputLabel = outputGroup.add("statictext", undefined, "输出文件夹：");
    outputLabel.preferredSize.width = 100;
    
    var outputField = outputGroup.add("edittext", undefined, "/Users/weiminxie/Downloads");
    outputField.preferredSize.width = 319;
    outputField.enabled = false;
    
    var outputBtn = outputGroup.add("button", undefined, "浏览...");
    outputBtn.preferredSize.width = 65;

    // 预览信息面板
    var previewPanel = dialog.add("panel");
    previewPanel.text = "排版预览（优化低留白）";
    previewPanel.orientation = "column";
    previewPanel.spacing = 6;
    previewPanel.margins = 12;
    previewPanel.alignment = "fill";
    previewPanel.preferredSize.height = 138;
    
    var previewContent = previewPanel.add("group");
    previewContent.orientation = "column";
    previewContent.spacing = 4;
    previewContent.alignment = "fill";
    
    var formatDisplay = previewContent.add("statictext", undefined, "胶片格式：半格");
    var countDisplay = previewContent.add("statictext", undefined, "照片数量：78 张");
    var layoutDisplay = previewContent.add("statictext", undefined, "排版布局：9 列 × 9 行");
    var orientationDisplay = previewContent.add("statictext", undefined, "方向处理：自动识别（短边为底）");
    var canvasDisplay = previewContent.add("statictext", undefined, "画布尺寸：1875 × 1250 px");

    // 按钮组
    var buttonGroup = dialog.add("group");
    buttonGroup.orientation = "row";
    buttonGroup.alignment = "center";
    buttonGroup.spacing = 54;
    
    var generateBtn = buttonGroup.add("button", undefined, "开始生成");
    generateBtn.preferredSize.width = 115;
    generateBtn.enabled = true;
    
    var cancelBtn = buttonGroup.add("button", undefined, "取消");
    cancelBtn.preferredSize.width = 115;

    // 事件处理
    function getSelectedFormat() {
        var leftBtns = leftCol.children;
        for (var i = 0; i < leftBtns.length; i++) {
            if (leftBtns[i].value) {
                return leftBtns[i].formatKey;
            }
        }
        
        var rightBtns = rightCol.children;
        for (var i = 0; i < rightBtns.length; i++) {
            if (rightBtns[i].value) {
                return rightBtns[i].formatKey;
            }
        }
        
        return selectedFormat;
    }

    function getOrientationMode() {
        var selectedText = orientationDropdown.selection.text;
        if (selectedText === orientationModes["auto_long"]) return "auto_long";
        if (selectedText === orientationModes["auto_short"]) return "auto_short";
        if (selectedText === orientationModes["keep"]) return "keep";
        if (selectedText === orientationModes["all_horizontal"]) return "all_horizontal";
        if (selectedText === orientationModes["all_vertical"]) return "all_vertical";
        return "auto_short";
    }

    function getCanvasSize() {
        var selectedText = canvasDropdown.selection.text;
        
        for (var i = 0; i < canvasSizes.length; i++) {
            if (canvasSizes[i].name === selectedText) {
                return {
                    width: canvasSizes[i].width,
                    height: canvasSizes[i].height,
                    name: canvasSizes[i].name
                };
            }
        }
        
        return {
            width: canvasSizes[1].width,
            height: canvasSizes[1].height,
            name: canvasSizes[1].name
        };
    }

    function updatePreview() {
        var inputPath = inputField.text;
        var formatKey = getSelectedFormat();
        var orientationMode = getOrientationMode();
        var canvasSize = getCanvasSize();
        
        var formatInfo = filmFormats[formatKey];
        formatDisplay.text = "胶片格式：" + formatInfo.displayName;
        canvasDisplay.text = "画布尺寸：" + canvasSize.width + " × " + canvasSize.height + " px";
        orientationDisplay.text = "方向处理：" + orientationModes[orientationMode];
        
        if (inputPath) {
            try {
                var folder = new Folder(inputPath);
                if (folder.exists) {
                    var photos = getValidPhotos(folder);
                    var count = photos.length;
                    
                    countDisplay.text = "照片数量：" + count + " 张";
                    
                    if (count > 0) {
                        var baseParams = filmFormats[formatKey];
                        var layoutParams = calculateHighDensityLayout(count, baseParams, canvasSize.width, canvasSize.height);
                        
                        layoutDisplay.text = "排版布局：" + layoutParams.cols + " 列 × " + layoutParams.rows + " 行";
                        
                        // 计算并显示填充率
                        var fillRate = calculateFillRate(layoutParams, canvasSize.width, canvasSize.height);
                        layoutDisplay.text += " （填充率：" + Math.round(fillRate * 100) + "%）";
                        
                        generateBtn.enabled = true;
                    } else {
                        layoutDisplay.text = "排版布局：未计算";
                        generateBtn.enabled = false;
                    }
                }
            } catch (e) {
                layoutDisplay.text = "排版布局：未计算";
                generateBtn.enabled = false;
            }
        } else {
            countDisplay.text = "照片数量：0 张";
            layoutDisplay.text = "排版布局：未计算";
            generateBtn.enabled = false;
        }
    }

    // 计算填充率的函数
    function calculateFillRate(layoutParams, canvasWidth, canvasHeight) {
        var usedWidth = layoutParams.cols * layoutParams.thumbW + (layoutParams.cols - 1) * layoutParams.spacing;
        var usedHeight = layoutParams.rows * layoutParams.thumbH + (layoutParams.rows - 1) * layoutParams.spacing;
        
        var actualUsedWidth = usedWidth + 2 * layoutParams.horizontalMargin;
        var actualUsedHeight = usedHeight + 2 * layoutParams.verticalMargin;
        
        return (actualUsedWidth * actualUsedHeight) / (canvasWidth * canvasHeight);
    }

    // 设置单选按钮事件
    function setupRadioButtonEvents() {
        var allButtons = [];
        
        var leftBtns = leftCol.children;
        for (var i = 0; i < leftBtns.length; i++) {
            allButtons.push(leftBtns[i]);
        }
        
        var rightBtns = rightCol.children;
        for (var i = 0; i < rightBtns.length; i++) {
            allButtons.push(rightBtns[i]);
        }
        
        for (var i = 0; i < allButtons.length; i++) {
            allButtons[i].onClick = function() {
                for (var j = 0; j < allButtons.length; j++) {
                    allButtons[j].value = false;
                }
                this.value = true;
                updatePreview();
            };
        }
    }
    
    setupRadioButtonEvents();

    orientationDropdown.onChange = updatePreview;
    canvasDropdown.onChange = updatePreview;

    // 按钮事件
    inputBtn.onClick = function() {
        var folder = Folder.selectDialog("选择包含照片的文件夹");
        if (folder) {
            inputField.text = folder.fsName;
            updatePreview();
        }
    };

    outputBtn.onClick = function() {
        var folder = Folder.selectDialog("选择输出文件夹");
        if (folder) {
            outputField.text = folder.fsName;
        }
    };

    generateBtn.onClick = function() {
        var formatKey = getSelectedFormat();
        var orientationMode = getOrientationMode();
        var canvasSize = getCanvasSize();
        var inputPath = inputField.text;
        var outputPath = outputField.text || inputPath;
        
        if (!inputPath) {
            alert("请选择照片文件夹！");
            return;
        }
        
        var inputFolder = new Folder(inputPath);
        var outputFolder = new Folder(outputPath);
        
        if (!inputFolder.exists) {
            alert("照片文件夹不存在！");
            return;
        }
        
        if (!outputFolder.exists) {
            if (!confirm("输出文件夹不存在，是否创建？")) {
                return;
            }
            outputFolder.create();
        }
        
        dialog.close();
        generateIndexSheet(formatKey, orientationMode, canvasSize, inputFolder, outputFolder);
    };

    cancelBtn.onClick = function() {
        dialog.close();
    };

    // 初始化预览
    updatePreview();

    return dialog;
}

// 高密度布局算法 - 专门为解决"留白太多"问题设计
function calculateHighDensityLayout(photoCount, baseParams, canvasWidth, canvasHeight) {
    var params = {
        thumbW: baseParams.thumbW,
        thumbH: baseParams.thumbH,
        spacing: baseParams.spacing,
        aspectRatio: baseParams.aspectRatio,
        maxDensity: baseParams.maxDensity || photoCount * 1.2
    };
    
    // 使用更小的边距
    var tightMargin = getTightMargins(canvasWidth, canvasHeight);
    
    // 可用空间（扣除极小的边距）
    var usableWidth = canvasWidth - 2 * tightMargin;
    var usableHeight = canvasHeight - 2 * tightMargin;
    
    // 计算最大可能的单元格尺寸
    var initialCalc = computeMaxThumbnailSize(
        photoCount, 
        params.aspectRatio, 
        usableWidth, 
        usableHeight, 
        params.spacing,
        params.maxDensity
    );
    
    // 进一步优化：尝试不同的列数配置以获得最高填充率
    var bestFillRate = 0;
    var bestLayout = null;
    
    var maxPossibleCols = Math.floor(usableWidth / (initialCalc.cellWidth * 0.7 + params.spacing));
    maxPossibleCols = Math.max(3, Math.min(maxPossibleCols, 15));
    
    var minPossibleCols = Math.max(2, Math.ceil(photoCount / 20));
    
    for (var cols = minPossibleCols; cols <= maxPossibleCols; cols++) {
        var rows = Math.ceil(photoCount / cols);
        
        // 计算该列数下的最大单元格尺寸
        var maxCellWidth = (usableWidth - (cols - 1) * params.spacing) / cols;
        var maxCellHeight = maxCellWidth / params.aspectRatio;
        
        // 检查高度限制
        var neededHeight = rows * maxCellHeight + (rows - 1) * params.spacing;
        if (neededHeight > usableHeight) {
            var scale = usableHeight / neededHeight;
            maxCellWidth *= scale;
            maxCellHeight *= scale;
        }
        
        // 计算填充率（不包括边距）
        var usedWidth = cols * maxCellWidth + (cols - 1) * params.spacing;
        var usedHeight = rows * maxCellHeight + (rows - 1) * params.spacing;
        var fillRate = (usedWidth * usedHeight) / (usableWidth * usableHeight);
        
        // 额外加分：如果正好能容纳所有照片
        if (cols * rows >= photoCount && cols * rows < photoCount * 1.02) {
            fillRate *= 1.03;
        }
        
        // 额外加分：方形或近方形布局
        if (Math.abs(cols - rows) <= 1) {
            fillRate *= 1.01;
        }
        
        if (fillRate > bestFillRate) {
            bestFillRate = fillRate;
            bestLayout = {
                cols: cols,
                rows: rows,
                cellWidth: maxCellWidth,
                cellHeight: maxCellHeight,
                usedWidth: usedWidth,
                usedHeight: usedHeight,
                fillRate: fillRate
            };
        }
    }
    
    if (!bestLayout) {
        bestLayout = {
            cols: initialCalc.cols,
            rows: initialCalc.rows,
            cellWidth: initialCalc.cellWidth,
            cellHeight: initialCalc.cellHeight,
            usedWidth: 0,
            usedHeight: 0,
            fillRate: 0
        };
    }
    
    // 计算边距（尽量小但仍保证居中）
    var horizMargin = tightMargin + Math.max(0, (usableWidth - bestLayout.usedWidth) / 2);
    var vertMargin = tightMargin + Math.max(0, (usableHeight - bestLayout.usedHeight) / 2);
    
    // 进一步压缩边距：如果填充率还不够高
    if (bestFillRate < 0.8) {
        horizMargin *= 0.9;
        vertMargin *= 0.9;
    }
    
    return {
        cols: bestLayout.cols,
        rows: bestLayout.rows,
        thumbW: bestLayout.cellWidth,
        thumbH: bestLayout.cellHeight,
        spacing: params.spacing,
        horizontalMargin: Math.max(tightMargin * 0.8, horizMargin),
        verticalMargin: Math.max(tightMargin * 0.8, vertMargin),
        fillRate: bestFillRate
    };
}

// 生成索引图主函数
function generateIndexSheet(formatKey, orientationMode, canvasSize, inputFolder, outputFolder) {
    try {
        var baseParams = filmFormats[formatKey];
        var photos = getValidPhotos(inputFolder);
        
        if (photos.length === 0) {
            alert("未找到有效照片文件！");
            return;
        }
        
        var layoutParams = calculateHighDensityLayout(photos.length, baseParams, canvasSize.width, canvasSize.height);
        
        var confirmMsg = "即将生成高密度索引图（优化减少留白）：\n\n" +
                        "胶片格式: " + filmFormats[formatKey].displayName + "\n" +
                        "照片数量: " + photos.length + " 张\n" +
                        "排版布局: " + layoutParams.cols + " 列 × " + layoutParams.rows + " 行\n" +
                        "预计填充率: " + Math.round(layoutParams.fillRate * 100) + "%\n" +
                        "画布尺寸: " + canvasSize.width + "×" + canvasSize.height + " px\n" +
                        "方向处理: " + orientationModes[orientationMode] + "\n\n" +
                        "是否开始生成？（这将产生更紧凑、留白更少的布局）";
        
        if (!confirm(confirmMsg)) {
            return;
        }
        
        var progressDialog = new Window("palette", "正在生成高密度索引图...");
        progressDialog.orientation = "column";
        progressDialog.spacing = 12;
        progressDialog.margins = 16;
        
        var progressText = progressDialog.add("statictext", undefined, "准备处理照片...");
        var progressBar = progressDialog.add("progressbar", undefined, 0, photos.length);
        progressBar.preferredSize.width = 368;
        
        progressDialog.show();
        
        var doc = app.documents.add(
            canvasSize.width, 
            canvasSize.height, 
            300,
            "高密度索引图_" + formatKey + "_" + photos.length + "张",
            NewDocumentMode.RGB,
            DocumentFill.WHITE
        );
        
        var startTime = new Date();
        var successCount = 0;
        var rotatedCount = 0;
        
        for (var i = 0; i < photos.length; i++) {
            try {
                progressText.text = "正在处理 " + (i + 1) + "/" + photos.length + " 张照片...";
                progressBar.value = i + 1;
                
                var col = i % layoutParams.cols;
                var row = Math.floor(i / layoutParams.cols);
                var cellX = layoutParams.horizontalMargin + col * (layoutParams.thumbW + layoutParams.spacing);
                var cellY = layoutParams.verticalMargin + row * (layoutParams.thumbH + layoutParams.spacing);
                
                // 边界安全检查（由于高密度布局，边界更紧）
                cellX = Math.max(0, Math.min(cellX, canvasSize.width - layoutParams.thumbW));
                cellY = Math.max(0, Math.min(cellY, canvasSize.height - layoutParams.thumbH));
                
                var result = processPhotoWithOrientation(photos[i], doc, layoutParams, cellX, cellY, i+1, orientationMode);
                if (result.success) {
                    successCount++;
                    if (result.rotated) {
                        rotatedCount++;
                    }
                }
                
                if (i % 15 === 0) $.sleep(5);
                
            } catch (e) {
                // 继续处理
            }
        }
        
        progressDialog.close();
        var endTime = new Date();
        var processingTime = Math.round((endTime - startTime) / 1000);
        
        if (successCount > 0) {
            saveDocument(doc, formatKey, photos.length, outputFolder, canvasSize);
            
            // 显示优化结果的详细信息
            var actualFillRate = calculateActualFillRate(doc, photos.length, layoutParams);
            showHighDensityCompleteMessage(
                successCount, photos.length, rotatedCount, processingTime, 
                outputFolder.fsName, orientationMode, actualFillRate, layoutParams.cols, layoutParams.rows
            );
        } else {
            alert("❌ 未能成功处理任何照片！");
            doc.close(SaveOptions.DONOTSAVECHANGES);
        }
        
    } catch (error) {
        alert("处理过程中出错：\n" + error.message);
    }
}

// 计算实际填充率
function calculateActualFillRate(doc, photoCount, layoutParams) {
    var totalArea = doc.width.value * doc.height.value;
    var photoArea = photoCount * layoutParams.thumbW * layoutParams.thumbH;
    return photoArea / totalArea;
}

// 照片处理函数
function processPhotoWithOrientation(photoFile, mainDoc, layoutParams, cellX, cellY, index, orientationMode) {
    try {
        var photoDoc = app.open(photoFile);
        
        if (photoDoc.layers[0] && photoDoc.layers[0].isBackgroundLayer) {
            photoDoc.layers[0].isBackgroundLayer = false;
        }
        
        var originalWidth = photoDoc.width.value;
        var originalHeight = photoDoc.height.value;
        var rotated = false;
        
        switch (orientationMode) {
            case "auto_long":
                if (originalHeight > originalWidth) {
                    photoDoc.rotateCanvas(90);
                    rotated = true;
                    var temp = originalWidth;
                    originalWidth = originalHeight;
                    originalHeight = temp;
                }
                break;
            case "auto_short":
                if (originalWidth > originalHeight) {
                    photoDoc.rotateCanvas(90);
                    rotated = true;
                    var temp = originalWidth;
                    originalWidth = originalHeight;
                    originalHeight = temp;
                }
                break;
            case "all_horizontal":
                if (originalHeight > originalWidth) {
                    photoDoc.rotateCanvas(90);
                    rotated = true;
                    var temp = originalWidth;
                    originalWidth = originalHeight;
                    originalHeight = temp;
                }
                break;
            case "all_vertical":
                if (originalWidth > originalHeight) {
                    photoDoc.rotateCanvas(90);
                    rotated = true;
                    var temp = originalWidth;
                    originalWidth = originalHeight;
                    originalHeight = temp;
                }
                break;
        }
        
        var scale = Math.min(layoutParams.thumbW / originalWidth, layoutParams.thumbH / originalHeight);
        var newWidth = originalWidth * scale;
        var newHeight = originalHeight * scale;
        
        photoDoc.resizeImage(
            UnitValue(newWidth, "px"),
            UnitValue(newHeight, "px"),
            photoDoc.resolution,
            ResampleMethod.BICUBIC
        );
        
        photoDoc.selection.selectAll();
        photoDoc.selection.copy();
        photoDoc.close(SaveOptions.DONOTSAVECHANGES);
        
        app.activeDocument = mainDoc;
        var pastedLayer = mainDoc.paste();
        
        var layerBounds = pastedLayer.bounds;
        var layerWidth = layerBounds[2].value - layerBounds[0].value;
        var layerHeight = layerBounds[3].value - layerBounds[1].value;
        
        var offsetX = (layoutParams.thumbW - layerWidth) / 2;
        var offsetY = (layoutParams.thumbH - layerHeight) / 2;
        
        var finalX = cellX + offsetX;
        var finalY = cellY + offsetY;
        
        pastedLayer.translate(finalX - layerBounds[0].value, finalY - layerBounds[1].value);
        pastedLayer.name = "Photo_" + index + (rotated ? "_R" : "");
        
        return { success: true, rotated: rotated };
        
    } catch (e) {
        return { success: false, rotated: false };
    }
}

function saveDocument(doc, format, photoCount, outputFolder, canvasSize) {
    try {
        var timestamp = new Date();
        var timeStr = timestamp.getFullYear() + 
                     padZero(timestamp.getMonth() + 1) + 
                     padZero(timestamp.getDate()) + "_" + 
                     padZero(timestamp.getHours()) + 
                     padZero(timestamp.getMinutes());
        
        var fileName = "高密度索引图_" + filmFormats[format].displayName + "_" + photoCount + "张_" + timeStr + ".jpg";
        var saveFile = new File(outputFolder + "/" + fileName);
        
        var jpgOptions = new JPEGSaveOptions();
        jpgOptions.quality = 12;
        jpgOptions.embedColorProfile = true;
        
        doc.saveAs(saveFile, jpgOptions, true);
        
        return saveFile;
    } catch (e) {
        alert("保存文件时出错：\n" + e.message);
        return null;
    }
}

function showHighDensityCompleteMessage(successCount, totalCount, rotatedCount, processingTime, outputPath, orientationMode, fillRate, cols, rows) {
    var msg = "✅ 高密度索引图生成成功！\n\n" +
              "处理统计：\n" +
              "• 方向模式: " + orientationModes[orientationMode] + "\n" +
              "• 总照片数: " + totalCount + " 张\n" +
              "• 成功处理: " + successCount + " 张\n" +
              "• 排版布局: " + cols + " 列 × " + rows + " 行\n" +
              "• 填充率: " + Math.round(fillRate * 100) + "%\n";
    
    if (orientationMode !== "keep") {
        msg += "• 自动旋转: " + rotatedCount + " 张\n";
    }
    
    msg += "• 处理时间: " + processingTime + " 秒\n\n" +
           "保存位置:\n" + outputPath + "\n\n" +
           "备注：本次生成采用了高密度布局算法，留白已显著减少。\n" +
           "是否要打开文件夹查看文件？";
    
    if (confirm(msg)) {
        var folder = new Folder(outputPath);
        folder.execute();
    }
}

// 辅助函数保持不变
function getValidPhotos(folder) {
    var validExts = [".jpg", ".jpeg", ".png", ".tif", ".tiff"];
    var photos = [];
    
    try {
        var files = folder.getFiles();
        for (var i = 0; i < files.length; i++) {
            var file = files[i];
            if (file instanceof File) {
                var name = file.name.toLowerCase();
                var isPhoto = false;
                
                for (var j = 0; j < validExts.length; j++) {
                    if (name.indexOf(validExts[j]) > -1) {
                        isPhoto = true;
                        break;
                    }
                }
                
                if (isPhoto) {
                    photos.push(file);
                }
            }
        }
    } catch (e) {
        alert("读取文件夹失败：" + e.message);
        return [];
    }
    
    photos.sort(function(a, b) {
        return a.name.localeCompare(b.name, undefined, { numeric: true });
    });
    
    return photos;
}

function padZero(num) {
    return (num < 10 ? "0" : "") + num;
}

// 启动脚本
try {
    main();
} catch (e) {
    alert("脚本执行错误：\n" + e.message + "\n行号：" + e.line);
}