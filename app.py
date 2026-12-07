from flask import Flask, render_template, request, jsonify, send_from_directory
import os
import json
import base64
import requests
import uuid
import time
from PIL import Image
from io import BytesIO
import random
from datetime import datetime
import shutil

app = Flask(__name__)

# ============== مسیرها - اصلاح شده ==============
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# مسیرهای اصلی پروژه
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
OUTPUT_FOLDER = os.path.join(BASE_DIR, 'output')
THUMBNAIL_FOLDER = os.path.join(OUTPUT_FOLDER, 'thumbnails')

# مسیر انتقال به Axiom Media
TRANSFER_FOLDER = os.path.join(BASE_DIR, '..', 'Axiom Media', 'Engine', 'User', 'Pictures')

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['OUTPUT_FOLDER'] = OUTPUT_FOLDER
app.config['THUMBNAIL_FOLDER'] = THUMBNAIL_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024
app.config['TRANSFER_FOLDER'] = TRANSFER_FOLDER

# ساخت پوشه‌ها
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)
os.makedirs(THUMBNAIL_FOLDER, exist_ok=True)

# فایل‌های دیتابیس
THUMBNAIL_DB_FILE = os.path.join(THUMBNAIL_FOLDER, 'thumbnails_db.json')
PROMPTS_DB_FILE = os.path.join(OUTPUT_FOLDER, 'prompts_db.json')

COMFYUI_URL = "http://127.0.0.1:8188"

# مسیر لانچر برای CSS و JS
LAUNCHER_DIR = os.path.dirname(os.path.dirname(os.path.dirname(BASE_DIR)))
LAUNCHER_STATIC = os.path.join(LAUNCHER_DIR, 'static')

# ============== Routes ==============
@app.route('/generation')
def generation():
    return render_template('generation.html')

@app.route('/launcher-root-css')
def launcher_root_css():
    return send_from_directory(LAUNCHER_STATIC, 'css/root.css')

@app.route('/launcher-target-menu')
def launcher_target_menu():
    return send_from_directory(LAUNCHER_STATIC, 'js/developetargetmenu.js')


def load_thumbnail_db():
    if os.path.exists(THUMBNAIL_DB_FILE):
        with open(THUMBNAIL_DB_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_thumbnail_db(db):
    with open(THUMBNAIL_DB_FILE, 'w', encoding='utf-8') as f:
        json.dump(db, f, ensure_ascii=False, indent=2)

def load_prompts_db():
    if os.path.exists(PROMPTS_DB_FILE):
        with open(PROMPTS_DB_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {}

def save_prompts_db(db):
    with open(PROMPTS_DB_FILE, 'w', encoding='utf-8') as f:
        json.dump(db, f, ensure_ascii=False, indent=2)

def save_image_prompt(filename, prompt):
    prompts_db = load_prompts_db()
    prompts_db[filename] = prompt
    save_prompts_db(prompts_db)

def create_api_workflow(image_filename, prompt):
    """ساخت ورک‌فلو به فرمت API برای ComfyUI"""
    workflow = {
        "1": {
            "class_type": "LoadImage",
            "inputs": {
                "image": image_filename,
                "upload": "image"
            }
        },
        "2": {
            "class_type": "ImageScaleToTotalPixels",
            "inputs": {
                "image": ["1", 0],
                "upscale_method": "lanczos",
                "megapixels": 1
            }
        },
        "3": {
            "class_type": "UNETLoader",
            "inputs": {
                "unet_name": "qwen_image_edit_2509_fp8_e4m3fn.safetensors",
                "weight_dtype": "default"
            }
        },
        "4": {
            "class_type": "LoraLoaderModelOnly",
            "inputs": {
                "model": ["3", 0],
                "lora_name": "Qwen-Image-Edit-2509-Lightning-4steps-V1.0-bf16.safetensors",
                "strength_model": 1
            }
        },
        "5": {
            "class_type": "ModelSamplingAuraFlow",
            "inputs": {
                "model": ["4", 0],
                "shift": 3
            }
        },
        "6": {
            "class_type": "CFGNorm",
            "inputs": {
                "model": ["5", 0],
                "strength": 1
            }
        },
        "7": {
            "class_type": "CLIPLoader",
            "inputs": {
                "clip_name": "qwen_2.5_vl_7b_fp8_scaled.safetensors",
                "type": "qwen_image",
                "device": "default"
            }
        },
        "8": {
            "class_type": "VAELoader",
            "inputs": {
                "vae_name": "qwen_image_vae.safetensors"
            }
        },
        "9": {
            "class_type": "VAEEncode",
            "inputs": {
                "pixels": ["2", 0],
                "vae": ["8", 0]
            }
        },
        "10": {
            "class_type": "TextEncodeQwenImageEditPlus",
            "inputs": {
                "clip": ["7", 0],
                "vae": ["8", 0],
                "image1": ["2", 0],
                "prompt": prompt
            }
        },
        "11": {
            "class_type": "TextEncodeQwenImageEditPlus",
            "inputs": {
                "clip": ["7", 0],
                "vae": ["8", 0],
                "image1": ["2", 0],
                "prompt": ""
            }
        },
        "12": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["6", 0],
                "positive": ["10", 0],
                "negative": ["11", 0],
                "latent_image": ["9", 0],
                "seed": random.randint(0, 2**63 - 1),
                "steps": 4,
                "cfg": 1,
                "sampler_name": "euler",
                "scheduler": "simple",
                "denoise": 1
            }
        },
        "13": {
            "class_type": "VAEDecode",
            "inputs": {
                "samples": ["12", 0],
                "vae": ["8", 0]
            }
        },
        "14": {
            "class_type": "SaveImage",
            "inputs": {
                "images": ["13", 0],
                "filename_prefix": "ComfyUI"
            }
        }
    }
    
    return workflow


def create_image_generation_workflow(prompt, width, height, steps):
    """ساخت ورک‌فلو تولید عکس برای ComfyUI"""
    workflow = {
        "1": {
            "class_type": "VAEDecode",
            "inputs": {
                "samples": ["6", 0],
                "vae": ["2", 2]
            }
        },
        "2": {
            "class_type": "CheckpointLoaderSimple",
            "inputs": {
                "ckpt_name": "celestreal3final.eN5U.safetensors"
            }
        },
        "4": {
            "class_type": "CLIPTextEncode",
            "inputs": {
                "text": prompt,
                "clip": ["2", 1]
            }
        },
        "6": {
            "class_type": "KSampler",
            "inputs": {
                "seed": random.randint(0, 2**63 - 1),
                "steps": steps,
                "cfg": 7.5,
                "sampler_name": "euler",
                "scheduler": "simple",
                "denoise": 1,
                "model": ["2", 0],
                "positive": ["4", 0],
                "negative": ["8", 0],
                "latent_image": ["7", 0]
            }
        },
        "7": {
            "class_type": "EmptyLatentImage",
            "inputs": {
                "width": width,
                "height": height,
                "batch_size": 1
            }
        },
        "8": {
            "class_type": "CLIPTextEncode",
            "inputs": {
                "text": "(worst quality, low quality:1.4), (color cast, color bleeding, global color shift:1.3), (ambient color spill, environmental coloring:1.2)",
                "clip": ["2", 1]
            }
        },
        "5": {
            "class_type": "SaveImage",
            "inputs": {
                "images": ["1", 0],
                "filename_prefix": "generated"
            }
        }
    }
    
    return workflow

def cleanup_duplicate_prompts():
    """حذف پرامپت‌های تکراری از فایل prompt.ini"""
    try:
        archive_file = 'prompt.ini'
        
        if not os.path.exists(archive_file):
            return
        
        with open(archive_file, 'r', encoding='utf-8') as f:
            content = f.read()
        
        sections = content.split('[')
        unique_prompts = []
        new_content = ''
        
        for section in sections[1:]:
            lines = section.split('\n')
            date = lines[0].replace(']', '').strip()
            prompt = ''
            
            for line in lines[1:]:
                if line.startswith('prompt = '):
                    prompt = line.replace('prompt = ', '').strip()
                    break
            
            if prompt and prompt not in unique_prompts:
                unique_prompts.append(prompt)
                new_content += f"[{date}]\nprompt = {prompt}\n"
        
        with open(archive_file, 'w', encoding='utf-8') as f:
            f.write(new_content)
        
        print(f"پاکسازی پرامپت‌های تکراری انجام شد. {len(unique_prompts)} پرامپت باقی ماند")
    except Exception as e:
        print(f"خطا در پاکسازی پرامپت‌های تکراری: {str(e)}")

def save_prompt_to_archive(prompt):
    """ذخیره پرامپت در فایل prompt.ini با بررسی تکراری بودن"""
    try:
        archive_file = 'prompt.ini'
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        existing_prompts = []
        if os.path.exists(archive_file):
            with open(archive_file, 'r', encoding='utf-8') as f:
                content = f.read()
            
            sections = content.split('[')
            for section in sections[1:]:
                lines = section.split('\n')
                for line in lines[1:]:
                    if line.startswith('prompt = '):
                        existing_prompt = line.replace('prompt = ', '').strip()
                        if existing_prompt == prompt:
                            existing_prompts.append(existing_prompt)
        
        if prompt in existing_prompts:
            print(f"پرامپت تکراری است و ذخیره نمی‌شود: {prompt[:50]}...")
            return False
        
        entry = f"\n[{timestamp}]\nprompt = {prompt}\n"
        
        with open(archive_file, 'a', encoding='utf-8') as f:
            f.write(entry)
        
        print(f"پرامپت در آرشیو ذخیره شد: {prompt[:50]}...")
        return True
    except Exception as e:
        print(f"خطا در ذخیره پرامپت: {str(e)}")
        return False

cleanup_duplicate_prompts()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/gallery')
def gallery():
    return render_template('gallery.html')

@app.route('/get_gallery_images', methods=['GET'])
def get_gallery_images():
    try:
        images = []
        output_folder = app.config['OUTPUT_FOLDER']
        thumbnail_folder = app.config['THUMBNAIL_FOLDER']
        thumbnail_db = load_thumbnail_db()
        prompts_db = load_prompts_db()
        
        if os.path.exists(output_folder):
            for filename in os.listdir(output_folder):
                if filename.endswith(('.png', '.jpg', '.jpeg', '.webp')):
                    filepath = os.path.join(output_folder, filename)
                    stat = os.stat(filepath)
                    
                    thumbnail_filename = f'thumb_{filename}'
                    thumbnail_path = os.path.join(thumbnail_folder, thumbnail_filename)
                    
                    if filename not in thumbnail_db or not os.path.exists(thumbnail_path):
                        try:
                            img = Image.open(filepath)
                            img.thumbnail((300, 300), Image.Resampling.LANCZOS)
                            
                            if img.mode in ('RGBA', 'P'):
                                img = img.convert('RGB')
                            
                            img.save(thumbnail_path, format="JPEG", quality=70)
                            thumbnail_db[filename] = thumbnail_filename
                        except Exception as e:
                            print(f"خطا در ساخت تامبنیل برای {filename}: {str(e)}")
                            thumbnail_db[filename] = None
                    
                    images.append({
                        'filename': filename,
                        'url': f'/output/{filename}',
                        'thumbnail_url': f'/output/thumbnails/{thumbnail_filename}' if thumbnail_db.get(filename) else f'/output/{filename}',
                        'created_at': stat.st_mtime,
                        'prompt': prompts_db.get(filename, '')
                    })
        
        save_thumbnail_db(thumbnail_db)
        
        images.sort(key=lambda x: x['created_at'], reverse=True)
        
        return jsonify({
            'success': True,
            'images': images
        })
    except Exception as e:
        print(f"خطا در خواندن گالری: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/delete_gallery_image', methods=['POST'])
def delete_gallery_image():
    try:
        data = request.json
        filename = data.get('filename')
        
        if not filename:
            return jsonify({'success': False, 'error': 'نام فایل الزامی است'}), 400
        
        filepath = os.path.join(app.config['OUTPUT_FOLDER'], filename)
        
        if not os.path.exists(filepath):
            return jsonify({'success': False, 'error': 'فایل وجود ندارد'}), 404
        
        os.remove(filepath)
        
        thumbnail_db = load_thumbnail_db()
        thumbnail_filename = thumbnail_db.get(filename)
        if thumbnail_filename:
            thumbnail_path = os.path.join(app.config['THUMBNAIL_FOLDER'], thumbnail_filename)
            if os.path.exists(thumbnail_path):
                os.remove(thumbnail_path)
            del thumbnail_db[filename]
            save_thumbnail_db(thumbnail_db)
        
        return jsonify({'success': True})
    except Exception as e:
        print(f"خطا در حذف تصویر: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/transfer_gallery_image', methods=['POST'])
def transfer_gallery_image():
    try:
        data = request.json
        filename = data.get('filename')
        
        if not filename:
            return jsonify({'success': False, 'error': 'نام فایل الزامی است'}), 400
        
        source_path = os.path.join(app.config['OUTPUT_FOLDER'], filename)
        
        if not os.path.exists(source_path):
            return jsonify({'success': False, 'error': 'فایل وجود ندارد'}), 404
        
        transfer_folder = os.path.abspath(app.config['TRANSFER_FOLDER'])
        os.makedirs(transfer_folder, exist_ok=True)
        
        destination_path = os.path.join(transfer_folder, filename)
        
        shutil.move(source_path, destination_path)
        
        thumbnail_db = load_thumbnail_db()
        thumbnail_filename = thumbnail_db.get(filename)
        if thumbnail_filename:
            thumbnail_path = os.path.join(app.config['THUMBNAIL_FOLDER'], thumbnail_filename)
            if os.path.exists(thumbnail_path):
                os.remove(thumbnail_path)
            del thumbnail_db[filename]
            save_thumbnail_db(thumbnail_db)
        
        print(f"تصویر منتقل شد: {filename} -> {destination_path}")
        
        return jsonify({
            'success': True,
            'message': 'تصویر با موفقیت منتقل شد'
        })
    except Exception as e:
        print(f"خطا در انتقال تصویر: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/edit_gallery_image', methods=['POST'])
def edit_gallery_image():
    try:
        data = request.json
        filename = data.get('filename')
        prompt = data.get('prompt')
        
        if not filename or not prompt:
            return jsonify({'success': False, 'error': 'نام فایل و پرامپت الزامی است'}), 400
        
        filepath = os.path.join(app.config['OUTPUT_FOLDER'], filename)
        
        if not os.path.exists(filepath):
            return jsonify({'success': False, 'error': 'فایل وجود ندارد'}), 404
        
        result = send_to_comfyui(filepath, prompt)
        
        if result.get('success'):
            output_image_data = result['output_image']
            output_bytes = base64.b64decode(output_image_data.split(',')[1])
            output_image = Image.open(BytesIO(output_bytes))
            
            original_image = Image.open(filepath)
            output_image = output_image.resize(original_image.size, Image.Resampling.LANCZOS)
            
            output_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            output_filename = f'edited_{output_timestamp}_{uuid.uuid4().hex[:8]}.png'
            output_path = os.path.join(app.config['OUTPUT_FOLDER'], output_filename)
            output_image.save(output_path, format="PNG")
            
            return jsonify({
                'success': True,
                'output_image': output_image_data,
                'saved_path': output_filename,
                'message': 'تصویر با موفقیت ویرایش شد'
            })
        else:
            return jsonify({
                'success': False,
                'error': result.get('error', 'خطا در پردازش تصویر')
            }), 500
            
    except Exception as e:
        print(f"خطا در ویرایش تصویر گالری: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/get_prompt_archive', methods=['GET'])
def get_prompt_archive():
    """خواندن آرشیو پرامپت از فایل prompt.ini"""
    try:
        archive_file = 'prompt.ini'
        prompts = []
        
        if os.path.exists(archive_file):
            with open(archive_file, 'r', encoding='utf-8') as f:
                content = f.read()
            
            sections = content.split('[')
            for section in sections[1:]:
                lines = section.split('\n')
                date = lines[0].replace(']', '').strip()
                prompt = ''
                
                for line in lines[1:]:
                    if line.startswith('prompt = '):
                        prompt = line.replace('prompt = ', '').strip()
                        break
                
                if prompt:
                    prompts.append({
                        'date': date,
                        'prompt': prompt
                    })
        
        prompts.reverse()
        
        return jsonify({
            'success': True,
            'prompts': prompts
        })
    except Exception as e:
        print(f"خطا در خواندن آرشیو: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/delete_prompt', methods=['POST'])
def delete_prompt():
    """حذف پرامپت از فایل prompt.ini"""
    try:
        data = request.json
        prompt_to_delete = data.get('prompt')
        
        if not prompt_to_delete:
            return jsonify({'success': False, 'error': 'پرامپت الزامی است'}), 400
        
        archive_file = 'prompt.ini'
        
        if not os.path.exists(archive_file):
            return jsonify({'success': False, 'error': 'فایل آرشیو وجود ندارد'}), 404
        
        with open(archive_file, 'r', encoding='utf-8') as f:
            content = f.read()
        
        sections = content.split('[')
        new_content = ''
        
        for section in sections[1:]:
            lines = section.split('\n')
            date = lines[0].replace(']', '').strip()
            prompt = ''
            
            for line in lines[1:]:
                if line.startswith('prompt = '):
                    prompt = line.replace('prompt = ', '').strip()
                    break
            
            if prompt != prompt_to_delete:
                new_content += f"[{date}]\nprompt = {prompt}\n"
        
        with open(archive_file, 'w', encoding='utf-8') as f:
            f.write(new_content)
        
        print(f"پرامپت حذف شد: {prompt_to_delete[:50]}...")
        return jsonify({'success': True})
    except Exception as e:
        print(f"خطا در حذف پرامپت: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/update_prompt', methods=['POST'])
def update_prompt():
    """ویرایش پرامپت در فایل prompt.ini"""
    try:
        data = request.json
        old_prompt = data.get('old_prompt')
        new_prompt = data.get('new_prompt')
        
        if not old_prompt or not new_prompt:
            return jsonify({'success': False, 'error': 'پرامپت قدیمی و جدید الزامی است'}), 400
        
        archive_file = 'prompt.ini'
        
        if not os.path.exists(archive_file):
            return jsonify({'success': False, 'error': 'فایل آرشیو وجود ندارد'}), 404
        
        with open(archive_file, 'r', encoding='utf-8') as f:
            content = f.read()
        
        sections = content.split('[')
        new_content = ''
        
        for section in sections[1:]:
            lines = section.split('\n')
            date = lines[0].replace(']', '').strip()
            prompt = ''
            
            for line in lines[1:]:
                if line.startswith('prompt = '):
                    prompt = line.replace('prompt = ', '').strip()
                    break
            
            if prompt == old_prompt:
                new_content += f"[{date}]\nprompt = {new_prompt}\n"
            else:
                new_content += f"[{date}]\nprompt = {prompt}\n"
        
        with open(archive_file, 'w', encoding='utf-8') as f:
            f.write(new_content)
        
        print(f"پرامپت ویرایش شد: {old_prompt[:50]}... -> {new_prompt[:50]}...")
        return jsonify({'success': True})
    except Exception as e:
        print(f"خطا در ویرایش پرامپت: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/upload', methods=['POST'])
def upload_image():
    """آپلود تصویر و پردازش ناحیه انتخاب شده"""
    try:
        data = request.json
        image_data = data.get('image')
        crop_data = data.get('crop')
        prompt = data.get('prompt')
        full_process = data.get('full_process', False)
        
        if not image_data or not prompt or not crop_data:
            return jsonify({'success': False, 'error': 'داده‌های ناقص'}), 400
        
        image_bytes = base64.b64decode(image_data.split(',')[1])
        full_image = Image.open(BytesIO(image_bytes))
        
        if full_process:
            print("حالت Full Process فعال است - پردازش کل تصویر")
            
            timestamp = str(uuid.uuid4())
            full_path = os.path.join(app.config['UPLOAD_FOLDER'], f'full_{timestamp}.png')
            full_image.save(full_path)
            
            result = send_to_comfyui(full_path, prompt)
            
            if result.get('success'):
                output_image_data = result['output_image']
                output_bytes = base64.b64decode(output_image_data.split(',')[1])
                output_image = Image.open(BytesIO(output_bytes))
                
                output_image = output_image.resize(full_image.size, Image.Resampling.LANCZOS)
                
                output_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                output_filename = f'output_full_{output_timestamp}_{uuid.uuid4().hex[:8]}.png'
                output_path = os.path.join(app.config['OUTPUT_FOLDER'], output_filename)
                output_image.save(output_path, format="PNG")
                print(f"تصویر کامل نهایی ذخیره شد: {output_path}")
                
                buffered = BytesIO()
                output_image.save(buffered, format="PNG")
                output_image_base64 = base64.b64encode(buffered.getvalue()).decode('utf-8')
                
                return jsonify({
                    'success': True,
                    'output_image': f"data:image/png;base64,{output_image_base64}",
                    'saved_path': output_filename,
                    'message': 'تصویر با موفقیت پردازش شد'
                })
            else:
                return jsonify({
                    'success': False,
                    'error': result.get('error', 'خطا در پردازش تصویر')
                }), 500
        
        else:
            x = max(0, int(crop_data.get('x', 0)))
            y = max(0, int(crop_data.get('y', 0)))
            width = int(crop_data.get('width', 0))
            height = int(crop_data.get('height', 0))
            
            img_width, img_height = full_image.size
            x = min(x, img_width)
            y = min(y, img_height)
            width = min(width, img_width - x)
            height = min(height, img_height - y)
            
            if width <= 0 or height <= 0:
                return jsonify({'success': False, 'error': 'ناحیه انتخاب نامعتبر است'}), 400
            
            cropped_image = full_image.crop((x, y, x + width, y + height))
            
            timestamp = str(uuid.uuid4())
            cropped_path = os.path.join(app.config['UPLOAD_FOLDER'], f'cropped_{timestamp}.png')
            full_path = os.path.join(app.config['UPLOAD_FOLDER'], f'full_{timestamp}.png')
            
            cropped_image.save(cropped_path)
            full_image.save(full_path)
            
            print(f"تصویر برش خورده: {cropped_path}")
            print(f"ابعاد برش: {width}x{height}")
            
            result = send_to_comfyui(cropped_path, prompt)
            
            if result.get('success'):
                output_image_data = result['output_image']
                output_bytes = base64.b64decode(output_image_data.split(',')[1])
                output_image = Image.open(BytesIO(output_bytes))
                
                output_image = output_image.resize((width, height), Image.Resampling.LANCZOS)
                
                full_image.paste(output_image, (x, y))
                
                output_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                output_filename = f'output_{output_timestamp}_{uuid.uuid4().hex[:8]}.png'
                output_path = os.path.join(app.config['OUTPUT_FOLDER'], output_filename)
                
                full_image.save(output_path, format="PNG")
                print(f"تصویر کامل نهایی ذخیره شد: {output_path}")
                
                buffered = BytesIO()
                full_image.save(buffered, format="PNG")
                full_image_base64 = base64.b64encode(buffered.getvalue()).decode('utf-8')
                
                return jsonify({
                    'success': True,
                    'output_image': f"data:image/png;base64,{full_image_base64}",
                    'saved_path': output_filename,
                    'message': 'تصویر با موفقیت پردازش شد'
                })
            else:
                return jsonify({
                    'success': False,
                    'error': result.get('error', 'خطا در پردازش تصویر')
                }), 500
            
    except Exception as e:
        print(f"خطا: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/generate', methods=['POST'])
def generate_image():
    """تولید تصویر با استفاده از ComfyUI"""
    try:
        data = request.json
        prompt = data.get('prompt')
        width = int(data.get('width', 512))
        height = int(data.get('height', 1024))
        steps = int(data.get('steps', 60))
        save_to_archive = data.get('save_to_archive', False)
        
        if not prompt:
            return jsonify({'success': False, 'error': 'پرامپت الزامی است'}), 400
        
        width = max(64, min(width, 2048))
        height = max(64, min(height, 2048))
        steps = max(1, min(steps, 150))
        
        workflow = create_image_generation_workflow(prompt, width, height, steps)
        
        payload = {
            "prompt": workflow,
            "client_id": str(uuid.uuid4())
        }
        
        print("ارسال ورک‌فلو تولید تصویر به ComfyUI...")
        response = requests.post(f"{COMFYUI_URL}/prompt", json=payload)
        
        if response.status_code != 200:
            error_msg = f'خطا در اجرای ورک‌فلو: {response.text}'
            print(error_msg)
            return jsonify({'success': False, 'error': error_msg}), 500
        
        result = response.json()
        prompt_id = result.get('prompt_id')
        
        if not prompt_id:
            return jsonify({'success': False, 'error': 'prompt_id دریافت نشد'}), 500
        
        print(f"prompt_id: {prompt_id}")
        
        output_image = wait_for_completion(prompt_id)
        
        if output_image:
            output_image_data = output_image.split(',')[1]
            output_bytes = base64.b64decode(output_image_data)
            output_image_pil = Image.open(BytesIO(output_bytes))
            
            output_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            output_filename = f'generated_{output_timestamp}_{uuid.uuid4().hex[:8]}.png'
            output_path = os.path.join(app.config['OUTPUT_FOLDER'], output_filename)
            output_image_pil.save(output_path, format="PNG")
            print(f"تصویر تولید شده ذخیره شد: {output_path}")

            save_image_prompt(output_filename, prompt)
            
            if save_to_archive:
                save_prompt_to_archive(prompt)
                cleanup_duplicate_prompts()
            
            return jsonify({
                'success': True,
                'output_image': output_image,
                'saved_path': output_filename,
                'message': 'تصویر با موفقیت تولید شد'
            })
        else:
            return jsonify({
                'success': False,
                'error': 'زمان پردازش به پایان رسید یا خطا در اجرا'
            }), 500
            
    except Exception as e:
        print(f"خطا: {str(e)}")
        return jsonify({'success': False, 'error': str(e)}), 500

def send_to_comfyui(image_path, prompt):
    """ارسال تصویر برش خورده به ComfyUI"""
    try:
        with open(image_path, 'rb') as f:
            files = {'image': (os.path.basename(image_path), f, 'image/png')}
            upload_response = requests.post(
                f"{COMFYUI_URL}/upload/image",
                files=files
            )
            
        if upload_response.status_code != 200:
            return {'success': False, 'error': f'خطا در آپلود تصویر: {upload_response.text}'}
        
        upload_result = upload_response.json()
        uploaded_filename = upload_result.get('name')
        
        if not uploaded_filename:
            return {'success': False, 'error': 'نام فایل آپلود شده دریافت نشد'}
        
        print(f"تصویر آپلود شد: {uploaded_filename}")
        
        workflow = create_api_workflow(uploaded_filename, prompt)
        
        payload = {
            "prompt": workflow,
            "client_id": str(uuid.uuid4())
        }
        
        print("ارسال ورک‌فلو به ComfyUI...")
        response = requests.post(f"{COMFYUI_URL}/prompt", json=payload)
        
        if response.status_code != 200:
            error_msg = f'خطا در اجرای ورک‌فلو: {response.text}'
            print(error_msg)
            return {'success': False, 'error': error_msg}
        
        result = response.json()
        prompt_id = result.get('prompt_id')
        
        if not prompt_id:
            return {'success': False, 'error': 'prompt_id دریافت نشد'}
        
        print(f"prompt_id: {prompt_id}")
        
        output_image = wait_for_completion(prompt_id)
        
        if output_image:
            return {'success': True, 'output_image': output_image}
        else:
            return {'success': False, 'error': 'زمان پردازش به پایان رسید یا خطا در اجرا'}
            
    except Exception as e:
        print(f"خطا: {str(e)}")
        return {'success': False, 'error': str(e)}

def wait_for_completion(prompt_id, timeout=300):
    """انتظار برای تکمیل پردازش در ComfyUI"""
    start_time = time.time()
    last_status = None
    
    while time.time() - start_time < timeout:
        try:
            history_response = requests.get(f"{COMFYUI_URL}/history/{prompt_id}")
            
            if history_response.status_code == 200:
                history = history_response.json()
                
                if prompt_id in history:
                    prompt_history = history[prompt_id]
                    
                    if 'status' in prompt_history:
                        status = prompt_history['status']
                        status_str = status.get('status_str', '')
                        
                        if status_str == 'error':
                            error_msg = status.get('messages', ['خطای ناشناخته'])[0]
                            print(f"خطا در اجرا: {error_msg}")
                            return None
                        elif status_str == 'success':
                            outputs = prompt_history.get('outputs', {})
                            
                            for node_id, node_output in outputs.items():
                                if 'images' in node_output:
                                    images = node_output['images']
                                    if images:
                                        image_data = images[0]
                                        filename = image_data['filename']
                                        subfolder = image_data.get('subfolder', '')
                                        image_type = image_data.get('type', 'output')
                                        
                                        params = {
                                            'filename': filename,
                                            'type': image_type
                                        }
                                        if subfolder:
                                            params['subfolder'] = subfolder
                                        
                                        image_url = f"{COMFYUI_URL}/view"
                                        img_response = requests.get(image_url, params=params)
                                        
                                        if img_response.status_code == 200:
                                            img_base64 = base64.b64encode(img_response.content).decode('utf-8')
                                            print(f"تصویر خروجی دریافت شد: {filename}")
                                            return f"data:image/png;base64,{img_base64}"
                                        
                                        direct_url = f"{COMFYUI_URL}/view"
                                        if subfolder:
                                            direct_url += f"?filename={filename}&subfolder={subfolder}&type={image_type}"
                                        else:
                                            direct_url += f"?filename={filename}&type={image_type}"
                                        
                                        img_response = requests.get(direct_url)
                                        if img_response.status_code == 200:
                                            img_base64 = base64.b64encode(img_response.content).decode('utf-8')
                                            print(f"تصویر خروجی دریافت شد (روش دوم): {filename}")
                                            return f"data:image/png;base64,{img_base64}"
            
            time.sleep(2)
            
        except Exception as e:
            print(f"خطا در بررسی وضعیت: {e}")
            time.sleep(2)
    
    print("زمان پردازش به پایان رسید")
    return None

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/output/<filename>')
def output_file(filename):
    return send_from_directory(app.config['OUTPUT_FOLDER'], filename)

@app.route('/output/thumbnails/<filename>')
def thumbnail_file(filename):
    return send_from_directory(app.config['THUMBNAIL_FOLDER'], filename)

if __name__ == '__main__':
    app.run(debug=True, port=5031)