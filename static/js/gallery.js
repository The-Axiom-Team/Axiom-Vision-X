let currentEditFilename = null;

document.addEventListener('DOMContentLoaded', function() {
    const backBtn = document.getElementById('backBtn');
    const galleryGrid = document.getElementById('galleryGrid');
    const editPromptModal = document.getElementById('editPromptModal');
    const editPromptTextarea = document.getElementById('editPromptTextarea');
    const editPromptSend = document.getElementById('editPromptSend');
    const editPromptCancel = document.getElementById('editPromptCancel');
    const loading = document.getElementById('loading');
    const imageViewerModal = document.getElementById('imageViewerModal');
    const imageViewerImg = document.getElementById('imageViewerImg');

    backBtn.addEventListener('click', function() {
        window.location.href = '/';
    });

    imageViewerModal.addEventListener('click', function() {
        imageViewerModal.classList.remove('active');
        imageViewerImg.src = '';
    });

    editPromptCancel.addEventListener('click', function(e) {
        e.stopPropagation();
        editPromptModal.classList.remove('active');
        editPromptTextarea.value = '';
        currentEditFilename = null;
    });

    editPromptModal.addEventListener('click', function(e) {
        if (e.target === editPromptModal) {
            editPromptModal.classList.remove('active');
            editPromptTextarea.value = '';
            currentEditFilename = null;
        }
    });

    editPromptSend.addEventListener('click', function() {
        const prompt = editPromptTextarea.value.trim();
        
        if (!prompt || !currentEditFilename) {
            alert('لطفاً پرامپت را وارد کنید');
            return;
        }
        
        loading.classList.add('active');
        editPromptModal.classList.remove('active');
        
        fetch('/edit_gallery_image', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                filename: currentEditFilename,
                prompt: prompt
            })
        })
        .then(response => response.json())
        .then(result => {
            if (result.success) {
                loadGalleryImages();
                editPromptTextarea.value = '';
                currentEditFilename = null;
            } else {
                alert('خطا: ' + (result.error || 'خطای ناشناخته'));
            }
        })
        .catch(error => {
            console.error('Error:', error);
            alert('خطا در ارتباط با سرور');
        })
        .finally(() => {
            loading.classList.remove('active');
        });
    });

    function showPromptModal(prompt) {
        // ایجاد مودال برای نمایش پرامپت
        const modal = document.createElement('div');
        modal.className = 'prompt-viewer-modal';
        modal.innerHTML = `
            <div class="prompt-viewer-content">
                <h3>پرامپت تصویر</h3>
                <p>${prompt}</p>
                <button class="prompt-close-btn">بستن</button>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        modal.addEventListener('click', function(e) {
            if (e.target === modal || e.target.classList.contains('prompt-close-btn')) {
                modal.remove();
            }
        });
    }

    function loadGalleryImages() {
        fetch('/get_gallery_images')
            .then(response => response.json())
            .then(data => {
                if (data.success && data.images.length > 0) {
                    galleryGrid.innerHTML = '';
                    
                    data.images.forEach(image => {
                        const item = document.createElement('div');
                        item.className = 'gallery-item';
                        
                        const img = document.createElement('img');
                        img.src = image.thumbnail_url;
                        img.alt = image.filename;
                        img.loading = 'lazy';
                        
                        const actions = document.createElement('div');
                        actions.className = 'gallery-item-actions';
                        
                        // دکمه نمایش پرامپت
                        const promptBtn = document.createElement('button');
                        promptBtn.className = 'gallery-prompt-btn';
                        promptBtn.title = 'نمایش پرامپت';
                        promptBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                            </svg>
                        `;
                        
                        // دکمه ویرایش
                        const editBtn = document.createElement('button');
                        editBtn.className = 'gallery-edit-btn';
                        editBtn.title = 'ویرایش با AI';
                        editBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                            </svg>
                        `;
                        
                        // دکمه انتقال
                        const transferBtn = document.createElement('button');
                        transferBtn.className = 'gallery-transfer-btn';
                        transferBtn.title = 'انتقال';
                        transferBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M5 12h14"/>
                                <polyline points="12 5 19 12 12 19"/>
                            </svg>
                        `;
                        
                        // دکمه حذف
                        const deleteBtn = document.createElement('button');
                        deleteBtn.className = 'gallery-delete-btn';
                        deleteBtn.title = 'حذف';
                        deleteBtn.innerHTML = `
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                <line x1="10" y1="11" x2="10" y2="17"/>
                                <line x1="14" y1="11" x2="14" y2="17"/>
                            </svg>
                        `;
                        
                        // رویداد کلیک برای نمایش پرامپت
                        promptBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            if (image.prompt) {
                                showPromptModal(image.prompt);
                            } else {
                                alert('پرامپتی برای این تصویر ثبت نشده است');
                            }
                        });
                        
                        // رویداد کلیک برای ویرایش
                        editBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            currentEditFilename = image.filename;
                            editPromptTextarea.value = image.prompt || '';
                            editPromptModal.classList.add('active');
                            editPromptTextarea.focus();
                        });
                        
                        // رویداد کلیک برای انتقال
                        transferBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            
                            fetch('/transfer_gallery_image', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({
                                    filename: image.filename
                                })
                            })
                            .then(response => response.json())
                            .then(result => {
                                if (result.success) {
                                    alert('تصویر با موفقیت منتقل شد');
                                    loadGalleryImages();
                                } else {
                                    alert('خطا: ' + (result.error || 'خطای ناشناخته'));
                                }
                            })
                            .catch(error => {
                                console.error('Error:', error);
                                alert('خطا در ارتباط با سرور');
                            });
                        });
                        
                        // رویداد کلیک برای حذف
                        deleteBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            if (confirm('آیا از حذف این تصویر مطمئن هستید؟')) {
                                fetch('/delete_gallery_image', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json',
                                    },
                                    body: JSON.stringify({
                                        filename: image.filename
                                    })
                                })
                                .then(response => response.json())
                                .then(result => {
                                    if (result.success) {
                                        loadGalleryImages();
                                    } else {
                                        alert('خطا در حذف تصویر');
                                    }
                                })
                                .catch(error => {
                                    console.error('Error:', error);
                                    alert('خطا در ارتباط با سرور');
                                });
                            }
                        });
                        
                        // رویداد کلیک برای نمایش تصویر کامل
                        item.addEventListener('click', function() {
                            imageViewerImg.src = image.url;
                            imageViewerModal.classList.add('active');
                        });
                        
                        // اضافه کردن دکمه‌ها به actions
                        actions.appendChild(promptBtn);
                        actions.appendChild(editBtn);
                        actions.appendChild(transferBtn);
                        actions.appendChild(deleteBtn);
                        
                        item.appendChild(img);
                        item.appendChild(actions);
                        
                        galleryGrid.appendChild(item);
                    });
                } else {
                    galleryGrid.innerHTML = '<p style="text-align: center; color: #666; margin-top: 50px; grid-column: 1 / -1;">تصویری در گالری وجود ندارد</p>';
                }
            })
            .catch(error => {
                console.error('Error loading gallery:', error);
                galleryGrid.innerHTML = '<p style="text-align: center; color: #666; margin-top: 50px; grid-column: 1 / -1;">خطا در بارگذاری گالری</p>';
            });
    }

    // بارگذاری اولیه گالری
    loadGalleryImages();
});