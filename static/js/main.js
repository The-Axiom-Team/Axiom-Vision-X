let selectedImage = null;
let selectionBox = null;
let isSelecting = false;
let startX, startY;
let currentSelection = null;
let isFullProcess = false;
let isPromptArchiveEnabled = false;
let isCompareModeEnabled = false;
let isBrushActive = false;
let isEraserActive = false;
let isPencilActive = false;
let isDrawing = false;
let brushSize = 10;
let pencilSize = 2;
let drawingCanvas = null;
let drawingContext = null;
let lastX = 0;
let lastY = 0;
let isCanvasInitialized = false;
let undoStack = [];
let smoothDrawing = false;
let smoothX = 0;
let smoothY = 0;
let lastInputImage = null;
let lastOutputImage = null;
let hasUploadedImage = false;
let lastDrawingImage = null;
let hasDrawnSinceLastProcess = false;


// همین تابع رو اضافه کن
function watchAccentColor() {
    let socket = null;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;
    
    function connectWebSocket() {
        try {
            socket = new WebSocket('ws://localhost:5031/ws');
            
            socket.onopen = function() {
                console.log('WebSocket connected');
                reconnectAttempts = 0;
            };
            
            socket.onmessage = function(event) {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'accent_color_changed') {
                        console.log('Accent color changed:', data.color);
                        document.documentElement.style.setProperty('--accent', data.color);
                        
                        // آپدیت عناصر
                        updateAccentElements(data.color);
                    }
                } catch (e) {
                    console.error('Error parsing WebSocket message:', e);
                }
            };
            
            socket.onclose = function() {
                console.log('WebSocket disconnected');
                if (reconnectAttempts < maxReconnectAttempts) {
                    reconnectAttempts++;
                    setTimeout(connectWebSocket, 2000);
                }
            };
            
            socket.onerror = function(error) {
                console.error('WebSocket error:', error);
            };
        } catch (e) {
            console.error('Error connecting WebSocket:', e);
        }
    }
    
    function updateAccentElements(color) {
        document.querySelectorAll('.generate-btn, .option-btn.selected, .bottom-btn.active, .open-archive-btn').forEach(el => {
            el.style.backgroundColor = color;
        });
    }
    
    connectWebSocket();
}

document.addEventListener('DOMContentLoaded', function() {
    watchAccentColor();
    const uploadBtn = document.getElementById('uploadBtn');
    const fileInput = document.getElementById('fileInput');
    const imageContainer = document.getElementById('imageContainer');
    const mainImage = document.getElementById('mainImage');
    const selectionLayer = document.getElementById('selectionLayer');
    const selectionBox = document.getElementById('selectionBox');
    const overlay = document.getElementById('overlay');
    const promptContainer = document.getElementById('promptContainer');
    const promptInput = document.getElementById('promptInput');
    const loading = document.getElementById('loading');
    const fullProcessToggle = document.getElementById('fullProcessToggle');
    const compareModeToggle = document.getElementById('compareModeToggle');
    const generateBtn = document.getElementById('generateBtn');
    const genPrompt = document.getElementById('genPrompt');
    const genWidth = document.getElementById('genWidth');
    const genHeight = document.getElementById('genHeight');
    const genSteps = document.getElementById('genSteps');
    const promptArchiveToggle = document.getElementById('promptArchiveToggle');
    const promptArchivePanel = document.getElementById('promptArchivePanel');
    const promptArchiveList = document.getElementById('promptArchiveList');
    const closeArchivePanel = document.getElementById('closeArchivePanel');
    const openArchivePanel = document.getElementById('openArchivePanel');
    const brushBtn = document.getElementById('brushBtn');
    const eraserBtn = document.getElementById('eraserBtn');
    const pencilBtn = document.getElementById('pencilBtn');
    const clearBtn = document.getElementById('clearBtn');
    const brushSizeSlider = document.getElementById('brushSizeSlider');
    const brushSizeValue = document.getElementById('brushSizeValue');
    const brushSizeSliderContainer = document.getElementById('brushSizeSliderContainer');
    const comparePanels = document.getElementById('comparePanels');
    const compareInputImage = document.getElementById('compareInputImage');
    const compareOutputImage = document.getElementById('compareOutputImage');
    const newBtn = document.getElementById('newBtn');
    const galleryBtn = document.getElementById('galleryBtn');
    drawingCanvas = document.getElementById('drawingCanvas');
    drawingContext = drawingCanvas.getContext('2d');

    // توابع نمایش و پنهان کردن لودینگ
    function showLoading() {
        loading.style.display = 'block';
    }

    function hideLoading() {
        loading.style.display = 'none';
    }

    galleryBtn.addEventListener('click', function() {
        window.location.href = '/gallery';
    });

    function initializeCanvas() {
        const width = parseInt(genWidth.value) || 512;
        const height = parseInt(genHeight.value) || 1024;
        
        drawingCanvas.width = width;
        drawingCanvas.height = height;
        drawingCanvas.style.width = width + 'px';
        drawingCanvas.style.height = height + 'px';
        
        if (!hasUploadedImage) {
            drawingContext.fillStyle = '#ffffff';
            drawingContext.fillRect(0, 0, width, height);
        }
        
        isCanvasInitialized = true;
        saveCanvasState();
    }

    function resizeCanvas() {
        const width = parseInt(genWidth.value) || 512;
        const height = parseInt(genHeight.value) || 1024;
        
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = drawingCanvas.width;
        tempCanvas.height = drawingCanvas.height;
        const tempContext = tempCanvas.getContext('2d');
        tempContext.drawImage(drawingCanvas, 0, 0);
        
        drawingCanvas.width = width;
        drawingCanvas.height = height;
        drawingCanvas.style.width = width + 'px';
        drawingCanvas.style.height = height + 'px';
        
        if (!hasUploadedImage) {
            drawingContext.fillStyle = '#ffffff';
            drawingContext.fillRect(0, 0, width, height);
        }
        drawingContext.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, 0, 0, width, height);
        saveCanvasState();
    }

    function saveCanvasState() {
        undoStack.push(drawingCanvas.toDataURL());
        if (undoStack.length > 50) {
            undoStack.shift();
        }
    }

    function undoLastAction() {
        if (undoStack.length > 1) {
            undoStack.pop();
            const previousState = undoStack[undoStack.length - 1];
            const img = new Image();
            img.onload = function() {
                drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                drawingContext.drawImage(img, 0, 0);
            };
            img.src = previousState;
        } else if (undoStack.length === 1) {
            drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
            if (!hasUploadedImage) {
                drawingContext.fillStyle = '#ffffff';
                drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
            }
            undoStack = [];
            saveCanvasState();
        }
    }

    document.addEventListener('keydown', function(e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z' || e.keyCode === 90)) {
            e.preventDefault();
            undoLastAction();
        }
    });

    genWidth.addEventListener('change', function() {
        if (isCanvasInitialized) {
            resizeCanvas();
        }
    });

    genHeight.addEventListener('change', function() {
        if (isCanvasInitialized) {
            resizeCanvas();
        }
    });

    window.addEventListener('resize', function() {
        if (isCanvasInitialized) {
            resizeCanvas();
        }
    });

    function activateBrush() {
        isBrushActive = true;
        isEraserActive = false;
        isPencilActive = false;
        
        brushBtn.classList.add('active');
        eraserBtn.classList.remove('active');
        pencilBtn.classList.remove('active');
        drawingCanvas.classList.add('active');
        drawingCanvas.classList.remove('eraser-active');
        brushSizeSliderContainer.classList.add('active');
        selectionLayer.style.display = 'none';
        overlay.style.display = 'none';
        promptContainer.style.display = 'none';
        currentSelection = null;
        selectionBox.style.display = 'none';
        if (!isCanvasInitialized) {
            initializeCanvas();
        }
    }

    function deactivateBrush() {
        isBrushActive = false;
        brushBtn.classList.remove('active');
        drawingCanvas.classList.remove('active');
        brushSizeSliderContainer.classList.remove('active');
    }

    function activateEraser() {
        isEraserActive = true;
        isBrushActive = false;
        isPencilActive = false;
        
        eraserBtn.classList.add('active');
        brushBtn.classList.remove('active');
        pencilBtn.classList.remove('active');
        drawingCanvas.classList.add('active');
        drawingCanvas.classList.add('eraser-active');
        brushSizeSliderContainer.classList.add('active');
        selectionLayer.style.display = 'none';
        overlay.style.display = 'none';
        promptContainer.style.display = 'none';
        currentSelection = null;
        selectionBox.style.display = 'none';
        if (!isCanvasInitialized) {
            initializeCanvas();
        }
    }

    function deactivateEraser() {
        isEraserActive = false;
        eraserBtn.classList.remove('active');
        drawingCanvas.classList.remove('active');
        drawingCanvas.classList.remove('eraser-active');
        brushSizeSliderContainer.classList.remove('active');
    }

    function activatePencil() {
        isPencilActive = true;
        isBrushActive = false;
        isEraserActive = false;
        
        pencilBtn.classList.add('active');
        brushBtn.classList.remove('active');
        eraserBtn.classList.remove('active');
        drawingCanvas.classList.add('active');
        drawingCanvas.classList.remove('eraser-active');
        brushSizeSliderContainer.classList.add('active');
        brushSizeSlider.value = pencilSize;
        brushSizeValue.textContent = 'سایز: ' + pencilSize;
        selectionLayer.style.display = 'none';
        overlay.style.display = 'none';
        promptContainer.style.display = 'none';
        currentSelection = null;
        selectionBox.style.display = 'none';
        if (!isCanvasInitialized) {
            initializeCanvas();
        }
    }

    function deactivatePencil() {
        isPencilActive = false;
        pencilBtn.classList.remove('active');
        drawingCanvas.classList.remove('active');
        brushSizeSliderContainer.classList.remove('active');
    }

    brushBtn.addEventListener('click', function() {
        if (isBrushActive) {
            deactivateBrush();
        } else {
            deactivateEraser();
            deactivatePencil();
            activateBrush();
            brushSize = parseInt(brushSizeSlider.value) || 10;
        }
    });

    eraserBtn.addEventListener('click', function() {
        if (isEraserActive) {
            deactivateEraser();
        } else {
            deactivateBrush();
            deactivatePencil();
            activateEraser();
            brushSize = parseInt(brushSizeSlider.value) || 10;
        }
    });

    pencilBtn.addEventListener('click', function() {
        if (isPencilActive) {
            deactivatePencil();
        } else {
            deactivateBrush();
            deactivateEraser();
            activatePencil();
            pencilSize = 2;
            brushSize = pencilSize;
            brushSizeSlider.value = pencilSize;
            brushSizeValue.textContent = 'سایز: ' + pencilSize;
        }
    });

    clearBtn.addEventListener('click', function() {
        if (!isCanvasInitialized) {
            initializeCanvas();
        }
        
        drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        
        if (!hasUploadedImage) {
            drawingContext.fillStyle = '#ffffff';
            drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        }
        
        undoStack = [];
        saveCanvasState();
        hasDrawnSinceLastProcess = false;
        lastDrawingImage = drawingCanvas.toDataURL();
    });

    brushSizeSlider.addEventListener('input', function() {
        brushSize = parseInt(this.value);
        brushSizeValue.textContent = 'سایز: ' + brushSize;
    });

    drawingCanvas.addEventListener('mousedown', function(e) {
        if (!isBrushActive && !isEraserActive && !isPencilActive) return;
        
        e.preventDefault();
        isDrawing = true;
        smoothDrawing = true;
        hasDrawnSinceLastProcess = true;
        const rect = drawingCanvas.getBoundingClientRect();
        lastX = e.clientX - rect.left;
        lastY = e.clientY - rect.top;
        smoothX = lastX;
        smoothY = lastY;
        
        drawingContext.beginPath();
        drawingContext.arc(lastX, lastY, brushSize / 2, 0, Math.PI * 2);
        if (isEraserActive) {
            if (hasUploadedImage) {
                drawingContext.clearRect(lastX - brushSize / 2, lastY - brushSize / 2, brushSize, brushSize);
            } else {
                drawingContext.fillStyle = '#ffffff';
                drawingContext.fill();
            }
        } else {
            drawingContext.fillStyle = '#000000';
            drawingContext.fill();
        }
    });

    drawingCanvas.addEventListener('mousemove', function(e) {
        if (!isDrawing || !smoothDrawing) return;
        
        e.preventDefault();
        const rect = drawingCanvas.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;
        
        smoothX = smoothX * 0.7 + currentX * 0.3;
        smoothY = smoothY * 0.7 + currentY * 0.3;
        
        const midX = (lastX + smoothX) / 2;
        const midY = (lastY + smoothY) / 2;
        
        drawingContext.beginPath();
        drawingContext.moveTo(lastX, lastY);
        drawingContext.quadraticCurveTo(smoothX, smoothY, midX, midY);
        
        if (isEraserActive) {
            if (hasUploadedImage) {
                drawingContext.globalCompositeOperation = 'destination-out';
                drawingContext.strokeStyle = 'rgba(0,0,0,1)';
            } else {
                drawingContext.strokeStyle = '#ffffff';
            }
        } else {
            drawingContext.strokeStyle = '#000000';
        }
        
        drawingContext.lineWidth = brushSize;
        drawingContext.lineCap = 'round';
        drawingContext.lineJoin = 'round';
        drawingContext.stroke();
        
        if (hasUploadedImage) {
            drawingContext.globalCompositeOperation = 'source-over';
        }
        
        lastX = smoothX;
        lastY = smoothY;
    });

    drawingCanvas.addEventListener('mouseup', function(e) {
        if (isDrawing) {
            isDrawing = false;
            smoothDrawing = false;
            lastDrawingImage = drawingCanvas.toDataURL();
            saveCanvasState();
        }
    });

    drawingCanvas.addEventListener('mouseleave', function(e) {
        if (isDrawing) {
            isDrawing = false;
            smoothDrawing = false;
            lastDrawingImage = drawingCanvas.toDataURL();
            saveCanvasState();
        }
    });

    drawingCanvas.addEventListener('contextmenu', function(e) {
        if (!isBrushActive && !isEraserActive && !isPencilActive) return;
        
        e.preventDefault();
        
        const rect = drawingCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const existingSlider = document.querySelector('.brush-context-slider');
        if (existingSlider) {
            existingSlider.remove();
        }
        
        const contextSlider = document.createElement('div');
        contextSlider.className = 'brush-context-slider';
        contextSlider.style.cssText = `
            position: absolute;
            left: ${x}px;
            top: ${y}px;
            z-index: 70;
            background: rgba(0, 0, 0, 0.8);
            padding: 10px;
            border-radius: 5px;
            display: flex;
            flex-direction: column;
            gap: 5px;
            align-items: center;
        `;
        
        const sliderInput = document.createElement('input');
        sliderInput.type = 'range';
        sliderInput.min = '1';
        sliderInput.max = '100';
        sliderInput.value = brushSize;
        sliderInput.style.width = '100px';
        
        const sliderValue = document.createElement('span');
        sliderValue.textContent = brushSize;
        sliderValue.style.color = '#fff';
        sliderValue.style.fontSize = '12px';
        
        sliderInput.addEventListener('input', function() {
            brushSize = parseInt(this.value);
            brushSizeValue.textContent = 'سایز: ' + brushSize;
            brushSizeSlider.value = brushSize;
            sliderValue.textContent = brushSize;
        });
        
        contextSlider.appendChild(sliderInput);
        contextSlider.appendChild(sliderValue);
        drawingCanvas.parentElement.appendChild(contextSlider);
        
        document.addEventListener('click', function closeContextSlider(e) {
            if (!contextSlider.contains(e.target)) {
                contextSlider.remove();
                document.removeEventListener('click', closeContextSlider);
            }
        });
    });

    // دکمه New
    newBtn.addEventListener('click', function() {
        selectedImage = null;
        lastInputImage = null;
        lastOutputImage = null;
        lastDrawingImage = null;
        hasUploadedImage = false;
        hasDrawnSinceLastProcess = false;
        isBrushActive = false;
        isEraserActive = false;
        isPencilActive = false;
        isDrawing = false;
        currentSelection = null;
        isCanvasInitialized = false;
        undoStack = [];
        
        mainImage.src = '';
        mainImage.style.display = 'none';
        
        drawingCanvas.classList.remove('active');
        drawingCanvas.classList.remove('eraser-active');
        drawingCanvas.classList.remove('transparent-bg');
        brushBtn.classList.remove('active');
        eraserBtn.classList.remove('active');
        pencilBtn.classList.remove('active');
        brushSizeSliderContainer.classList.remove('active');
        
        drawingCanvas.width = 0;
        drawingCanvas.height = 0;
        drawingCanvas.style.width = '0px';
        drawingCanvas.style.height = '0px';
        drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        
        selectionLayer.style.display = 'none';
        selectionBox.style.display = 'none';
        overlay.style.display = 'none';
        promptContainer.style.display = 'none';
        currentSelection = null;
        
        comparePanels.classList.remove('active');
        compareInputImage.src = '';
        compareInputImage.style.display = 'none';
        compareOutputImage.src = '';
        compareOutputImage.style.display = 'none';
        
        if (isCompareModeEnabled) {
            compareModeToggle.checked = false;
            isCompareModeEnabled = false;
        }
        
        if (isFullProcess) {
            fullProcessToggle.checked = false;
            isFullProcess = false;
        }
        
        genPrompt.value = '';
        genWidth.value = 512;
        genHeight.value = 1024;
        genSteps.value = 60;
        
        showSuccessMessage('پنل پاک شد');
    });

    // آپلود تصویر
    uploadBtn.addEventListener('click', function() {
        fileInput.click();
    });

    fileInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(event) {
                mainImage.src = event.target.result;
                mainImage.style.display = 'block';
                selectedImage = event.target.result;
                lastInputImage = event.target.result;
                hasUploadedImage = true;
                hasDrawnSinceLastProcess = false;
                
                drawingCanvas.classList.add('transparent-bg');
                
                if (isCanvasInitialized) {
                    drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                    undoStack = [];
                    saveCanvasState();
                }
                
                if (isFullProcess) {
                    selectionLayer.style.display = 'none';
                    showFullProcessPrompt();
                } else {
                    selectionLayer.style.display = 'block';
                    selectionBox.style.display = 'none';
                    overlay.style.display = 'none';
                    promptContainer.style.display = 'none';
                    currentSelection = null;
                }
            };
            reader.readAsDataURL(file);
        }
    });

    // تغییر وضعیت Full Process
    fullProcessToggle.addEventListener('change', function() {
        isFullProcess = this.checked;
        
        if (isFullProcess) {
            selectionLayer.style.display = 'none';
            selectionBox.style.display = 'none';
            overlay.style.display = 'none';
            currentSelection = null;
            
            if (drawingCanvas.width > 0 || selectedImage) {
                showFullProcessPrompt();
            }
        } else {
            if (selectedImage) {
                selectionLayer.style.display = 'block';
                promptContainer.style.display = 'none';
            }
        }
    });

    // تغییر وضعیت Compare Mode
    compareModeToggle.addEventListener('change', function() {
        isCompareModeEnabled = this.checked;
        
        if (isCompareModeEnabled) {
            comparePanels.classList.add('active');
            mainImage.style.display = 'none';
            drawingCanvas.style.display = 'none';
            selectionLayer.style.display = 'none';
            overlay.style.display = 'none';
            promptContainer.style.display = 'none';
            currentSelection = null;
            selectionBox.style.display = 'none';
            
            if (lastDrawingImage) {
                compareInputImage.src = lastDrawingImage;
                compareInputImage.style.display = 'block';
            } else if (lastInputImage) {
                compareInputImage.src = lastInputImage;
                compareInputImage.style.display = 'block';
            } else if (drawingCanvas.width > 0) {
                compareInputImage.src = drawingCanvas.toDataURL();
                compareInputImage.style.display = 'block';
            }
            
            if (lastOutputImage) {
                compareOutputImage.src = lastOutputImage;
                compareOutputImage.style.display = 'block';
            }
        } else {
            comparePanels.classList.remove('active');
            if (selectedImage) {
                mainImage.style.display = 'block';
            }
            if (isCanvasInitialized) {
                drawingCanvas.style.display = 'block';
            }
        }
    });

    // تغییر وضعیت Prompt Archive
    promptArchiveToggle.addEventListener('change', function() {
        isPromptArchiveEnabled = this.checked;
    });

    // باز کردن پنل آرشیو
    openArchivePanel.addEventListener('click', function() {
        promptArchivePanel.style.display = 'flex';
        openArchivePanel.style.display = 'none';
        loadPromptArchive();
    });

    // بستن پنل آرشیو
    closeArchivePanel.addEventListener('click', function() {
        promptArchivePanel.style.display = 'none';
        openArchivePanel.style.display = 'flex';
    });

    // بارگذاری آرشیو پرامپت
    function loadPromptArchive() {
        fetch('/get_prompt_archive')
            .then(response => response.json())
            .then(data => {
                if (data.success && data.prompts.length > 0) {
                    promptArchiveList.innerHTML = '';
                    data.prompts.forEach(promptData => {
                        const item = document.createElement('div');
                        item.className = 'prompt-archive-item';
                        
                        const text = document.createElement('div');
                        text.className = 'prompt-archive-item-text';
                        text.textContent = promptData.prompt;
                        
                        const date = document.createElement('div');
                        date.className = 'prompt-archive-item-date';
                        date.textContent = promptData.date;
                        
                        const actions = document.createElement('div');
                        actions.className = 'prompt-archive-item-actions';
                        
                        const editBtn = document.createElement('button');
                        editBtn.className = 'prompt-archive-item-edit';
                        editBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                        `;
                        
                        const deleteBtn = document.createElement('button');
                        deleteBtn.className = 'prompt-archive-item-delete';
                        deleteBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                <line x1="10" y1="11" x2="10" y2="17"/>
                                <line x1="14" y1="11" x2="14" y2="17"/>
                            </svg>
                        `;
                        
                        actions.appendChild(editBtn);
                        actions.appendChild(deleteBtn);
                        
                        item.appendChild(actions);
                        item.appendChild(text);
                        item.appendChild(date);
                        
                        item.addEventListener('click', function(e) {
                            if (e.target.closest('.prompt-archive-item-edit') || e.target.closest('.prompt-archive-item-delete')) {
                                return;
                            }
                            genPrompt.value = promptData.prompt;
                            promptArchivePanel.style.display = 'none';
                            openArchivePanel.style.display = 'flex';
                        });
                        
                        editBtn.addEventListener('click', function() {
                            const newPrompt = prompt('ویرایش پرامپت:', promptData.prompt);
                            if (newPrompt && newPrompt.trim() && newPrompt.trim() !== promptData.prompt) {
                                fetch('/update_prompt', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                    },
                                    body: JSON.stringify({
                                        old_prompt: promptData.prompt,
                                        new_prompt: newPrompt.trim()
                                    })
                                })
                                .then(response => response.json())
                                .then(result => {
                                    if (result.success) {
                                        loadPromptArchive();
                                    } else {
                                        alert('خطا در ویرایش پرامپت');
                                    }
                                })
                                .catch(error => {
                                    console.error('Error:', error);
                                    alert('خطا در ارتباط با سرور');
                                });
                            }
                        });
                        
                        deleteBtn.addEventListener('click', function() {
                            if (confirm('آیا از حذف این پرامپت مطمئن هستید؟')) {
                                fetch('/delete_prompt', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                    },
                                    body: JSON.stringify({
                                        prompt: promptData.prompt
                                    })
                                })
                                .then(response => response.json())
                                .then(result => {
                                    if (result.success) {
                                        loadPromptArchive();
                                    } else {
                                        alert('خطا در حذف پرامپت');
                                    }
                                })
                                .catch(error => {
                                    console.error('Error:', error);
                                    alert('خطا در ارتباط با سرور');
                                });
                            }
                        });
                        
                        promptArchiveList.appendChild(item);
                    });
                } else {
                    promptArchiveList.innerHTML = '<p class="archive-empty">پرامپتی ذخیره نشده است</p>';
                }
            })
            .catch(error => {
                console.error('Error loading archive:', error);
                promptArchiveList.innerHTML = '<p class="archive-empty">خطا در بارگذاری آرشیو</p>';
            });
    }

    function showFullProcessPrompt() {
        promptContainer.style.display = 'block';
        promptContainer.style.left = '50%';
        promptContainer.style.top = '50%';
        promptContainer.style.transform = 'translate(-50%, -50%)';
        promptInput.value = '';
        promptInput.focus();
    }

    // شروع انتخاب
    selectionLayer.addEventListener('mousedown', function(e) {
        if (!mainImage.src || isFullProcess) return;
        
        isSelecting = true;
        const rect = imageContainer.getBoundingClientRect();
        startX = e.clientX - rect.left;
        startY = e.clientY - rect.top;
        
        selectionBox.style.display = 'block';
        selectionBox.style.left = startX + 'px';
        selectionBox.style.top = startY + 'px';
        selectionBox.style.width = '0px';
        selectionBox.style.height = '0px';
        
        promptContainer.style.display = 'none';
        overlay.style.display = 'none';
    });

    // در حین انتخاب
    document.addEventListener('mousemove', function(e) {
        if (!isSelecting || isFullProcess) return;
        
        const rect = imageContainer.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;
        
        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);
        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);
        
        selectionBox.style.left = x + 'px';
        selectionBox.style.top = y + 'px';
        selectionBox.style.width = width + 'px';
        selectionBox.style.height = height + 'px';
    });

    // پایان انتخاب
    document.addEventListener('mouseup', function(e) {
        if (!isSelecting || isFullProcess) return;
        isSelecting = false;
        
        const rect = imageContainer.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;
        
        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);
        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);
        
        if (width < 10 || height < 10) {
            selectionBox.style.display = 'none';
            return;
        }
        
        currentSelection = { x, y, width, height };
        
        showOverlay(x, y, width, height);
        
        showPromptInput(x, y, width, height);
    });

    function showOverlay(x, y, width, height) {
        overlay.style.display = 'block';
        
        overlay.style.clipPath = `polygon(
            0% 0%, 
            0% 100%, 
            ${x}px 100%, 
            ${x}px ${y}px, 
            ${x + width}px ${y}px, 
            ${x + width}px ${y + height}px, 
            ${x}px ${y + height}px, 
            ${x}px 100%, 
            100% 100%, 
            100% 0%
        )`;
    }

    function showPromptInput(x, y, width, height) {
        promptContainer.style.display = 'block';
        promptContainer.style.left = (x + width / 2) + 'px';
        promptContainer.style.top = (y + height + 20) + 'px';
        promptContainer.style.transform = 'translateX(-50%)';
        
        promptInput.value = '';
        promptInput.focus();
    }

    // ارسال درخواست
    promptInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && promptInput.value.trim()) {
            e.preventDefault();
            sendRequest(promptInput.value.trim());
        }
    });

    // تولید تصویر
    generateBtn.addEventListener('click', function() {
        const prompt = genPrompt.value.trim();
        const width = parseInt(genWidth.value);
        const height = parseInt(genHeight.value);
        const steps = parseInt(genSteps.value);
        
        if (!prompt) {
            alert('لطفاً پرامپت را وارد کنید');
            return;
        }
        
        generateImage(prompt, width, height, steps);
    });

    async function generateImage(prompt, width, height, steps) {
        showLoading();
        
        try {
            const response = await fetch('/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    prompt: prompt,
                    width: width,
                    height: height,
                    steps: steps,
                    save_to_archive: isPromptArchiveEnabled
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                lastOutputImage = result.output_image;
                
                if (isCompareModeEnabled) {
                    if (lastDrawingImage) {
                        compareInputImage.src = lastDrawingImage;
                        compareInputImage.style.display = 'block';
                    } else if (lastInputImage) {
                        compareInputImage.src = lastInputImage;
                        compareInputImage.style.display = 'block';
                    } else if (drawingCanvas.width > 0) {
                        compareInputImage.src = drawingCanvas.toDataURL();
                        compareInputImage.style.display = 'block';
                    }
                    compareOutputImage.src = result.output_image;
                    compareOutputImage.style.display = 'block';
                    comparePanels.classList.add('active');
                } else {
                    mainImage.src = result.output_image;
                    mainImage.style.display = 'block';
                    selectedImage = result.output_image;
                    lastInputImage = result.output_image;
                }
                
                hasDrawnSinceLastProcess = false;
                
                if (!hasUploadedImage) {
                    drawingContext.fillStyle = '#ffffff';
                    drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                } else {
                    drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                }
                undoStack = [];
                saveCanvasState();
                
                selectionBox.style.display = 'none';
                overlay.style.display = 'none';
                promptContainer.style.display = 'none';
                currentSelection = null;
                
                showSuccessMessage('تصویر با موفقیت تولید شد');
            } else {
                alert('خطا: ' + (result.error || 'خطای ناشناخته'));
            }
        } catch (error) {
            console.error('Error:', error);
            alert('خطا در ارتباط با سرور');
        } finally {
            hideLoading();
        }
    }

    async function sendRequest(prompt) {
        showLoading();
        promptContainer.style.display = 'none';
        
        try {
            let cropData;
            let imageToSend;
            
            if (isFullProcess) {
                if (hasDrawnSinceLastProcess && drawingCanvas.width > 0) {
                    imageToSend = drawingCanvas.toDataURL();
                    lastInputImage = imageToSend;
                    cropData = {
                        x: 0,
                        y: 0,
                        width: drawingCanvas.width,
                        height: drawingCanvas.height
                    };
                } else if (drawingCanvas.width > 0 && !selectedImage) {
                    imageToSend = drawingCanvas.toDataURL();
                    lastInputImage = imageToSend;
                    cropData = {
                        x: 0,
                        y: 0,
                        width: drawingCanvas.width,
                        height: drawingCanvas.height
                    };
                } else if (selectedImage && !hasDrawnSinceLastProcess) {
                    imageToSend = selectedImage;
                    lastInputImage = selectedImage;
                    cropData = {
                        x: 0,
                        y: 0,
                        width: mainImage.naturalWidth,
                        height: mainImage.naturalHeight
                    };
                } else {
                    alert('لطفاً ابتدا نقاشی کنید یا تصویر آپلود کنید');
                    hideLoading();
                    return;
                }
            } else {
                if (!currentSelection) {
                    alert('لطفاً ابتدا یک ناحیه را انتخاب کنید');
                    hideLoading();
                    return;
                }
                
                const imgRect = mainImage.getBoundingClientRect();
                const containerRect = imageContainer.getBoundingClientRect();
                
                const scaleX = mainImage.naturalWidth / imgRect.width;
                const scaleY = mainImage.naturalHeight / imgRect.height;
                
                const relativeX = currentSelection.x - (imgRect.left - containerRect.left);
                const relativeY = currentSelection.y - (imgRect.top - containerRect.top);
                
                cropData = {
                    x: Math.round(relativeX * scaleX),
                    y: Math.round(relativeY * scaleY),
                    width: Math.round(currentSelection.width * scaleX),
                    height: Math.round(currentSelection.height * scaleY)
                };
                
                imageToSend = selectedImage;
                lastInputImage = selectedImage;
            }
            
            console.log('Processing mode:', isFullProcess ? 'Full Process' : 'Selection');
            console.log('Crop data:', cropData);
            
            const response = await fetch('/upload', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    image: imageToSend,
                    crop: cropData,
                    prompt: prompt,
                    full_process: isFullProcess
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                lastOutputImage = result.output_image;
                
                if (isCompareModeEnabled) {
                    if (lastDrawingImage) {
                        compareInputImage.src = lastDrawingImage;
                        compareInputImage.style.display = 'block';
                    } else if (lastInputImage) {
                        compareInputImage.src = lastInputImage;
                        compareInputImage.style.display = 'block';
                    }
                    compareOutputImage.src = result.output_image;
                    compareOutputImage.style.display = 'block';
                    comparePanels.classList.add('active');
                } else {
                    replaceSelection(result.output_image);
                }
                
                hasDrawnSinceLastProcess = false;
                
                if (!hasUploadedImage) {
                    drawingContext.fillStyle = '#ffffff';
                    drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                } else {
                    drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
                }
                undoStack = [];
                saveCanvasState();
                
                selectionBox.style.display = 'none';
                overlay.style.display = 'none';
                promptContainer.style.display = 'none';
                currentSelection = null;
                
                if (isFullProcess && !isCompareModeEnabled) {
                    showFullProcessPrompt();
                }
                
                showSuccessMessage('تغییرات اعمال شد');
            } else {
                alert('خطا: ' + (result.error || 'خطای ناشناخته'));
            }
        } catch (error) {
            console.error('Error:', error);
            alert('خطا در ارتباط با سرور');
        } finally {
            hideLoading();
        }
    }
    
    function replaceSelection(outputImageBase64) {
        mainImage.src = outputImageBase64;
        mainImage.style.display = 'block';
        selectedImage = outputImageBase64;
        lastInputImage = outputImageBase64;
        
        if (!hasUploadedImage) {
            drawingContext.fillStyle = '#ffffff';
            drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        } else {
            drawingContext.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
        }
        undoStack = [];
        saveCanvasState();
        
        selectionBox.style.display = 'none';
        overlay.style.display = 'none';
        promptContainer.style.display = 'none';
        currentSelection = null;
        
        if (isFullProcess) {
            showFullProcessPrompt();
        }
        
        showSuccessMessage('تغییرات اعمال شد');
    }
    
    function showSuccessMessage(message) {
        const successDiv = document.createElement('div');
        successDiv.className = 'success-message';
        successDiv.textContent = '✓ ' + message;
        successDiv.style.cssText = `
            position: absolute;
            top: 20px;
            right: 20px;
            background: #4CAF50;
            color: white;
            padding: 15px 25px;
            border-radius: 8px;
            font-size: 16px;
            z-index: 100;
            animation: slideIn 0.3s ease;
        `;
        
        imageContainer.appendChild(successDiv);
        
        setTimeout(() => {
            successDiv.remove();
        }, 3000);
    }
});


const generationBtn = document.getElementById('generationBtn');
generationBtn.addEventListener('click', function() {
    window.location.href = '/generation';
});