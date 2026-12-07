let isPromptArchiveEnabled = false;
let lastOutputImage = null;
let currentScale = 1;
let isZoomed = false;
let selectedValues = {};
let selectedEffects = []; // آرایه برای افکت‌های چندگانه

// این تابع رو جایگزین watchAccentColor کن
function watchAccentColor() {
    let lastAccentColor = '';
    
    async function checkAccentColor() {
        try {
            // fetch فایل root.css
            const response = await fetch('/launcher-root-css', { cache: 'no-store' });
            const cssText = await response.text();
            
            // استخراج --accent از CSS
            const accentMatch = cssText.match(/--accent:\s*([^;]+);/);
            const accentDarkMatch = cssText.match(/--accent-dark:\s*([^;]+);/);
            
            if (accentMatch && accentMatch[1].trim() !== lastAccentColor) {
                lastAccentColor = accentMatch[1].trim();
                console.log('Accent color changed to:', lastAccentColor);
                
                // اعمال رنگ جدید
                document.documentElement.style.setProperty('--accent', lastAccentColor);
                
                if (accentDarkMatch) {
                    document.documentElement.style.setProperty('--accent-dark', accentDarkMatch[1].trim());
                }
                
                // آپدیت مستقیم عناصر
                updateAccentElements(lastAccentColor);
            }
        } catch (error) {
            console.error('Error fetching root.css:', error);
        }
    }
    
    function updateAccentElements(color) {
        // آپدیت دکمه‌های با کلاس generate-btn
        document.querySelectorAll('.generate-btn').forEach(el => {
            el.style.backgroundColor = color;
        });
        
        // آپدیت گزینه‌های selected
        document.querySelectorAll('.option-btn.selected').forEach(el => {
            el.style.backgroundColor = color;
        });
        
        // آپدیت دکمه‌های active
        document.querySelectorAll('.bottom-btn.active').forEach(el => {
            el.style.backgroundColor = color;
        });
        
        // آپدیت open-archive-btn
        document.querySelectorAll('.open-archive-btn').forEach(el => {
            el.style.backgroundColor = color;
        });
    }
    
    // چک کردن هر 1 ثانیه
    setInterval(checkAccentColor, 1000);
    checkAccentColor();
}

document.addEventListener('DOMContentLoaded', function() {
    watchAccentColor();
    const backBtn = document.getElementById('backBtn');
    const galleryBtn = document.getElementById('galleryBtn');
    const generateBtn = document.getElementById('generateBtn');
    const genPrompt = document.getElementById('genPrompt');
    const genWidth = document.getElementById('genWidth');
    const genHeight = document.getElementById('genHeight');
    const genSteps = document.getElementById('genSteps');
    const loading = document.getElementById('loading');
    const generatedImage = document.getElementById('generatedImage');
    const imageContainer = document.getElementById('imageContainer');
    const promptArchivePanel = document.getElementById('promptArchivePanel');
    const promptArchiveList = document.getElementById('promptArchiveList');
    const closeArchivePanel = document.getElementById('closeArchivePanel');
    const openArchivePanel = document.getElementById('openArchivePanel');

    // توابع نمایش و پنهان کردن لودینگ
    function showLoading() {
        loading.style.display = 'block';
    }

    function hideLoading() {
        loading.style.display = 'none';
    }

    // بازگشت به صفحه اصلی
    backBtn.addEventListener('click', function() {
        window.location.href = '/';
    });

    // رفتن به گالری
    galleryBtn.addEventListener('click', function() {
        window.location.href = '/gallery';
    });

    // مدیریت منوهای بازشونده
    const selectGroups = document.querySelectorAll('[data-select-group]');
    const characterControls = document.querySelector('.character-controls');

    selectGroups.forEach(group => {
        const trigger = group.querySelector('.select-trigger');
        const options = group.querySelector('.select-options');
        const optionBtns = group.querySelectorAll('.option-btn');
        const targetId = trigger.getAttribute('data-target');
        const labelSpan = trigger.querySelector('.trigger-label');
        const isMultiSelect = targetId === 'effect'; // فقط منوی افکت چند انتخابی است
        
        // مقدار پیش‌فرض
        if (isMultiSelect) {
            selectedEffects = [];
        } else {
            selectedValues[targetId] = 'none';
        }
        
        // کلیک روی دکمه تریگر
        trigger.addEventListener('click', function(e) {
            e.stopPropagation();
            
            const isShowing = options.classList.contains('show');
            
            // بستن همه منوها
            selectGroups.forEach(otherGroup => {
                const otherOptions = otherGroup.querySelector('.select-options');
                const otherTrigger = otherGroup.querySelector('.select-trigger');
                otherOptions.classList.remove('show');
                otherTrigger.classList.remove('active');
                otherGroup.classList.remove('active-group');
            });
            
            // اگر منوی فعلی باز بود، ببند
            if (isShowing) {
                characterControls.classList.remove('menu-open');
                
                if (isMultiSelect) {
                    if (selectedEffects.length === 0) {
                        trigger.style.width = '48px';
                        trigger.style.minWidth = '48px';
                        trigger.style.padding = '0';
                    }
                } else if (selectedValues[targetId] === 'none') {
                    trigger.style.width = '48px';
                    trigger.style.minWidth = '48px';
                    trigger.style.padding = '0';
                }
                return;
            }
            
            // باز کردن منوی فعلی
            options.classList.add('show');
            trigger.classList.add('active');
            group.classList.add('active-group');
            characterControls.classList.add('menu-open');
            
            trigger.style.width = '48px';
            trigger.style.minWidth = '48px';
            trigger.style.padding = '0';
        });
        
        // انتخاب گزینه
        optionBtns.forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                
                const value = btn.getAttribute('data-value');
                const label = btn.getAttribute('data-label');
                
                if (isMultiSelect) {
                    // حالت چند انتخابی برای افکت
                    if (value === 'none') {
                        // پاک کردن همه افکت‌ها
                        selectedEffects = [];
                        optionBtns.forEach(b => b.classList.remove('selected'));
                        labelSpan.textContent = '';
                        trigger.style.width = '48px';
                        trigger.style.minWidth = '48px';
                        trigger.style.padding = '0';
                    } else {
                        // toggle افکت
                        const index = selectedEffects.indexOf(value);
                        if (index === -1) {
                            // اضافه کردن افکت
                            selectedEffects.push(value);
                            btn.classList.add('selected');
                        } else {
                            // حذف افکت
                            selectedEffects.splice(index, 1);
                            btn.classList.remove('selected');
                        }
                        
                        // آپدیت لیبل
                        if (selectedEffects.length === 0) {
                            labelSpan.textContent = '';
                            trigger.style.width = '48px';
                            trigger.style.minWidth = '48px';
                            trigger.style.padding = '0';
                        } else if (selectedEffects.length === 1) {
                            const firstLabel = optionBtns[Array.from(optionBtns).findIndex(b => b.getAttribute('data-value') === selectedEffects[0])].getAttribute('data-label');
                            labelSpan.textContent = firstLabel;
                            trigger.style.width = 'auto';
                            trigger.style.minWidth = '100px';
                            trigger.style.padding = '0 20px';
                        } else {
                            labelSpan.textContent = `${selectedEffects.length} Effects`;
                            trigger.style.width = 'auto';
                            trigger.style.minWidth = '120px';
                            trigger.style.padding = '0 20px';
                        }
                    }
                    
                    // منو باز بماند
                    return;
                } else {
                    // حالت تک انتخابی
                    selectedValues[targetId] = value;
                    
                    // حذف کلاس selected از همه
                    optionBtns.forEach(b => b.classList.remove('selected'));
                    
                    // اضافه کردن کلاس selected به گزینه انتخاب شده
                    btn.classList.add('selected');
                    
                    // آپدیت لیبل
                    if (value === 'none') {
                        labelSpan.textContent = '';
                        trigger.style.width = '48px';
                        trigger.style.minWidth = '48px';
                        trigger.style.padding = '0';
                    } else {
                        labelSpan.textContent = label || value;
                        trigger.style.width = 'auto';
                        trigger.style.minWidth = '100px';
                        trigger.style.padding = '0 20px';
                    }
                    
                    // بستن منو
                    options.classList.remove('show');
                    trigger.classList.remove('active');
                    group.classList.remove('active-group');
                    characterControls.classList.remove('menu-open');
                }
            });
        });
    });

    // بستن منوها با کلیک خارج
    document.addEventListener('click', function(e) {
        if (!e.target.closest('[data-select-group]')) {
            selectGroups.forEach(group => {
                const options = group.querySelector('.select-options');
                const trigger = group.querySelector('.select-trigger');
                const targetId = trigger.getAttribute('data-target');
                const isMultiSelect = targetId === 'effect';
                
                options.classList.remove('show');
                trigger.classList.remove('active');
                group.classList.remove('active-group');
                
                if (isMultiSelect) {
                    if (selectedEffects.length === 0) {
                        trigger.style.width = '48px';
                        trigger.style.minWidth = '48px';
                        trigger.style.padding = '0';
                    }
                } else if (selectedValues[targetId] === 'none') {
                    trigger.style.width = '48px';
                    trigger.style.minWidth = '48px';
                    trigger.style.padding = '0';
                }
            });
            if (characterControls) {
                characterControls.classList.remove('menu-open');
            }
        }
    });

    // ساخت پرامپت کامل با ترکیب منوها
// ساخت پرامپت کامل با ترکیب منوها
    function buildFullPrompt() {
        const basePrompt = genPrompt.value.trim();
        let promptParts = [];
        
        if (basePrompt) {
            promptParts.push(basePrompt);
        }
        
        // اضافه کردن مقادیر انتخاب شده
        Object.keys(selectedValues).forEach(key => {
            if (key !== 'effect' && selectedValues[key] !== 'none') {
                promptParts.push(selectedValues[key]);
            }
        });
        
        // اضافه کردن افکت‌های چندگانه
        if (selectedEffects.length > 0) {
            promptParts.push(selectedEffects.join(' and '));
        }
        
        // 🌟 اضافه کردن عبارت ثابت برای کنترل رنگ پس‌زمینه
        promptParts.push('**rest of the scene is neutral colored**');
        
        return promptParts.join(', ');
    }

    // تولید تصویر
    generateBtn.addEventListener('click', function() {
        const fullPrompt = buildFullPrompt();
        const width = parseInt(genWidth.value);
        const height = parseInt(genHeight.value);
        const steps = parseInt(genSteps.value);
        
        if (!fullPrompt) {
            alert('لطفاً پرامپت را وارد کنید');
            return;
        }
        
        generateImage(fullPrompt, width, height, steps);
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
                    save_to_archive: false
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                lastOutputImage = result.output_image;
                generatedImage.src = result.output_image;
                generatedImage.style.display = 'block';
                resetZoom();
                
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

    // قابلیت زوم با کلید وسط ماوس
    function resetZoom() {
        currentScale = 1;
        isZoomed = false;
        generatedImage.classList.remove('zoomed');
        generatedImage.style.transform = 'scale(1)';
        generatedImage.style.cursor = 'zoom-in';
    }

    function toggleZoom() {
        isZoomed = !isZoomed;
        
        if (isZoomed) {
            currentScale = 2;
            generatedImage.classList.add('zoomed');
            generatedImage.style.cursor = 'zoom-out';
        } else {
            currentScale = 1;
            generatedImage.classList.remove('zoomed');
            generatedImage.style.cursor = 'zoom-in';
        }
        
        generatedImage.style.transform = `scale(${currentScale})`;
    }

    generatedImage.addEventListener('mousedown', function(e) {
        if (e.button === 1) {
            e.preventDefault();
            e.stopPropagation();
            toggleZoom();
        }
    });

    generatedImage.addEventListener('auxclick', function(e) {
        if (e.button === 1) {
            e.preventDefault();
        }
    });

    generatedImage.addEventListener('contextmenu', function(e) {
        e.preventDefault();
    });

    // باز کردن پنل آرشیو
    openArchivePanel.addEventListener('click', function() {
        promptArchivePanel.style.display = 'flex';
        loadPromptArchive();
    });

    // بستن پنل آرشیو
    closeArchivePanel.addEventListener('click', function() {
        promptArchivePanel.style.display = 'none';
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

    // نمایش پیام موفقیت
    function showSuccessMessage(message) {
        const successDiv = document.createElement('div');
        successDiv.className = 'success-message';
        successDiv.textContent = '✓ ' + message;
        successDiv.style.cssText = `
            position: fixed;
            top: 80px;
            right: 20px;
            background: var(--accent);
            color: white;
            padding: 15px 25px;
            border-radius: 12px;
            font-size: 16px;
            z-index: 3000;
            animation: slideIn 0.3s ease;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
            backdrop-filter: blur(10px);
        `;
        
        document.body.appendChild(successDiv);
        
        setTimeout(() => {
            successDiv.remove();
        }, 3000);
    }
});