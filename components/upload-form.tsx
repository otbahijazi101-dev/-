'use client';

import { FormEvent, useMemo, useState } from 'react';
import { compressAudio } from '@/lib/audio-compress';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { readId3 } from '@/lib/id3';
import { supabaseUrl } from '@/lib/supabase/config';

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_COVER_SIZE = 5 * 1024 * 1024;
const TUS_CHUNK_SIZE = 6 * 1024 * 1024;
const UPLOAD_PATH_PREFIX = 'radio-resumable-path-v1:';
const UPLOAD_URL_PREFIX = 'radio-resumable-url-v1:';

const extensionByMime: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const supportedMimeTypes = new Set(Object.keys(extensionByMime));
const coverTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function slugify(title: string) {
  const base = title.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'track';
  return `${base}-${crypto.randomUUID().slice(0, 7)}`;
}

function fileIdentity(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}:${file.type}`;
}

function pathKey(userId: string, file: File) {
  return `${UPLOAD_PATH_PREFIX}${userId}:${fileIdentity(file)}`;
}

function urlKey(userId: string, file: File) {
  return `${UPLOAD_URL_PREFIX}${userId}:${fileIdentity(file)}`;
}

function getOrCreateStoragePath(userId: string, file: File, extension: string) {
  const key = pathKey(userId, file);
  const existing = localStorage.getItem(key);
  if (existing?.startsWith(`${userId}/`)) return existing;
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  localStorage.setItem(key, path);
  return path;
}

function clearResumeState(userId: string, file: File) {
  localStorage.removeItem(pathKey(userId, file));
  localStorage.removeItem(urlKey(userId, file));
}

function projectRefFromUrl() {
  try { return new URL(supabaseUrl).hostname.split('.')[0] || ''; } catch { return ''; }
}

function base64(value: string) {
  return btoa(unescape(encodeURIComponent(value)));
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function analyzeAudio(file: File) {
  try {
    const context = new AudioContext();
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const data = buffer.getChannelData(0);
    const buckets = 56;
    const size = Math.max(1, Math.floor(data.length / buckets));
    const peaks: number[] = [];
    let max = 0;
    for (let index = 0; index < buckets; index += 1) {
      let peak = 0;
      const start = index * size;
      const end = Math.min(data.length, start + size);
      for (let cursor = start; cursor < end; cursor += Math.max(1, Math.floor(size / 300))) {
        peak = Math.max(peak, Math.abs(data[cursor] || 0));
      }
      peaks.push(peak);
      max = Math.max(max, peak);
    }
    await context.close();
    return { duration: Math.round(buffer.duration), waveform: peaks.map((value) => Number((value / (max || 1)).toFixed(3))) };
  } catch {
    return { duration: null as number | null, waveform: null as number[] | null };
  }
}

async function analyzeVideo(file: File) {
  return new Promise<{ duration: number | null; thumbnail: Blob | null }>((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    let finished = false;
    const finish = (duration: number | null, thumbnail: Blob | null) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(url);
      resolve({ duration, thumbnail });
    };
    const failTimer = window.setTimeout(() => finish(null, null), 7000);
    video.onerror = () => { window.clearTimeout(failTimer); finish(null, null); };
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : null;
      video.currentTime = Math.min(1, Math.max(0, (video.duration || 1) / 5));
      video.onseeked = () => {
        window.clearTimeout(failTimer);
        try {
          const width = 960;
          const height = Math.max(360, Math.round(width * (video.videoHeight || 540) / (video.videoWidth || 960)));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(video, 0, 0, width, height);
          canvas.toBlob((blob) => finish(duration, blob), 'image/jpeg', 0.82);
        } catch { finish(duration, null); }
      };
    };
    video.src = url;
  });
}

type EditingTrack = {
  id: string;
  title: string;
  artist?: string | null;
  description: string | null;
  category: string | null;
  tags: string[] | null;
  storage_path: string;
  cover_path: string | null;
  mime_type: string | null;
};

export function UploadForm({ userId, isAdmin, editing }: { userId: string; isAdmin: boolean; editing?: EditingTrack }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  // Number of files picked, and the label of the file being uploaded when several were picked.
  const [count, setCount] = useState(0);
  const [batch, setBatch] = useState<string | null>(null);

  async function createTusUpload(file: File, storagePath: string, token: string) {
    const projectRef = projectRefFromUrl();
    if (!projectRef) throw new Error('missing_project');
    const endpoint = `https://${projectRef}.storage.supabase.co/storage/v1/upload/resumable`;
    const metadata = [
      ['bucketName', 'audio'],
      ['objectName', storagePath],
      ['contentType', file.type],
      ['cacheControl', '3600'],
    ].map(([key, value]) => `${key} ${base64(value)}`).join(',');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'Tus-Resumable': '1.0.0',
        'Upload-Length': String(file.size),
        'Upload-Metadata': metadata,
        'x-upsert': 'false',
      },
    });
    if (!response.ok) throw new Error('tus_create_failed');
    const location = response.headers.get('location');
    if (!location) throw new Error('tus_missing_location');
    return new URL(location, endpoint).toString();
  }

  async function getTusOffset(uploadUrl: string, token: string) {
    const response = await fetch(uploadUrl, {
      method: 'HEAD',
      headers: { authorization: `Bearer ${token}`, 'Tus-Resumable': '1.0.0' },
    });
    if (!response.ok) throw new Error('tus_head_failed');
    return Number(response.headers.get('upload-offset') || 0);
  }

  async function patchTusChunk(uploadUrl: string, token: string, chunk: Blob, offset: number) {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const response = await fetch(uploadUrl, {
          method: 'PATCH',
          headers: {
            authorization: `Bearer ${token}`,
            'Tus-Resumable': '1.0.0',
            'Upload-Offset': String(offset),
            'Content-Type': 'application/offset+octet-stream',
          },
          body: chunk,
        });
        if (!response.ok) throw new Error(`tus_patch_${response.status}`);
        return Number(response.headers.get('upload-offset') || offset + chunk.size);
      } catch (patchError) {
        lastError = patchError;
        if (attempt < 4) await sleep([0, 1500, 3000, 6000, 10000][attempt + 1]);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('tus_patch_failed');
  }

  async function uploadResumable(file: File, storagePath: string) {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) throw new Error('missing_upload_session');

    let uploadUrl = localStorage.getItem(urlKey(userId, file));
    let offset = 0;
    if (uploadUrl) {
      try {
        offset = await getTusOffset(uploadUrl, token);
        setUploadStatus('تم العثور على رفع سابق. نكمل من حيث توقف...');
      } catch {
        localStorage.removeItem(urlKey(userId, file));
        uploadUrl = null;
      }
    }

    if (!uploadUrl) {
      setUploadStatus('بدء رفع الملف...');
      uploadUrl = await createTusUpload(file, storagePath, token);
      localStorage.setItem(urlKey(userId, file), uploadUrl);
    }

    while (offset < file.size) {
      const end = Math.min(file.size, offset + TUS_CHUNK_SIZE);
      const chunk = file.slice(offset, end);
      try {
        offset = await patchTusChunk(uploadUrl, token, chunk, offset);
      } catch {
        try { offset = await getTusOffset(uploadUrl, token); } catch { /* keep last confirmed offset */ }
        throw new Error('tus_interrupted');
      }
      const percentage = Math.min(100, Math.round((offset / file.size) * 100));
      setUploadProgress(percentage);
      setUploadStatus(`جاري الرفع: ${percentage}%`);
    }

    localStorage.removeItem(urlKey(userId, file));
    setUploadProgress(100);
    setUploadStatus('اكتمل رفع الملف. جارٍ حفظ بياناته...');
  }

  // True when this exact file is already on the site, judged by its size before or after compression.
  async function alreadyUploaded(file: File) {
    const { count } = await supabase.from('tracks').select('id', { count: 'exact', head: true })
      .or(`file_size.eq.${file.size},source_size.eq.${file.size}`);
    return (count ?? 0) > 0;
  }

  type Job = {
    title: string;
    artist: string;
    description: string;
    category: string;
    tags: string[];
    mediaFile: File | null;
    coverBlob: File | Blob | null;
  };

  // Uploads one file and records it. Throws when any step fails.
  async function saveOne({ title, artist, description, category, tags, mediaFile, coverBlob: chosenCover }: Job) {
    const isVideo = mediaFile ? mediaFile.type.startsWith('video/') : Boolean(editing?.mime_type?.startsWith('video/'));
    const mediaAnalysis = mediaFile ? (isVideo ? await analyzeVideo(mediaFile) : await analyzeAudio(mediaFile)) : null;
    const generatedThumbnail = mediaAnalysis && isVideo && 'thumbnail' in mediaAnalysis ? mediaAnalysis.thumbnail : null;
    const waveform = mediaAnalysis && !isVideo && 'waveform' in mediaAnalysis ? mediaAnalysis.waveform : null;
    const duration = mediaAnalysis?.duration ?? null;

    // Audio is stored as a lighter copy when the picked file is heavier than it needs to be.
    let stored: File | null = mediaFile;
    if (mediaFile && !isVideo) {
      setUploadStatus('جاري ضغط الملف ليصير أخف...');
      const lighter = await compressAudio(mediaFile, mediaFile.name, setUploadProgress).catch(() => null);
      if (lighter) stored = lighter;
      setUploadProgress(0);
    }

    const extension = stored ? extensionByMime[stored.type] ?? 'media' : '';
    const storagePath = stored ? getOrCreateStoragePath(userId, stored, extension) : editing!.storage_path;
    if (stored) await uploadResumable(stored, storagePath);

    let coverPath: string | null = editing?.cover_path ?? null;
    let uploadedCoverPath: string | null = null;
    const coverBlob: File | Blob | null = chosenCover ?? generatedThumbnail;
    if (coverBlob) {
      setUploadStatus('تم رفع الملف. جارٍ رفع الغلاف...');
      const coverExt = coverBlob.type === 'image/png' ? 'png' : coverBlob.type === 'image/webp' ? 'webp' : 'jpg';
      uploadedCoverPath = `${userId}/${crypto.randomUUID()}.${coverExt}`;
      const { error: coverError } = await supabase.storage.from('covers').upload(uploadedCoverPath, coverBlob, {
        cacheControl: '3600', contentType: coverBlob.type || 'image/jpeg', upsert: false,
      });
      if (!coverError) coverPath = uploadedCoverPath;
    }

    const now = new Date().toISOString();
    setUploadStatus('جارٍ تسجيل المحتوى...');
    const values = {
      title,
      artist: artist || null,
      description: description || null,
      category: category || null,
      tags,
      cover_path: coverPath,
      ...(mediaFile ? {
        duration_seconds: duration,
        waveform,
        storage_path: storagePath,
        mime_type: stored?.type ?? mediaFile.type,
        file_size: stored?.size ?? mediaFile.size,
        source_size: mediaFile.size,
      } : {}),
      status: isAdmin ? 'published' : 'pending',
      published_at: isAdmin ? now : null,
      ...(editing ? { rejection_reason: null, updated_at: now } : {}),
    };
    const result = editing
      ? await supabase.from('tracks').update(values).eq('id', editing.id).eq('owner_id', userId).select('id').single()
      : await supabase.from('tracks').insert({ ...values, owner_id: userId, slug: slugify(title) });

    if (result.error) {
      if (mediaFile) await supabase.storage.from('audio').remove([storagePath]);
      if (uploadedCoverPath) await supabase.storage.from('covers').remove([uploadedCoverPath]);
      throw new Error('track_save_failed');
    }

    if (editing && (mediaFile || coverPath !== editing.cover_path)) {
      await fetch('/api/tracks/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackId: editing.id,
          audioPath: mediaFile ? editing.storage_path : null,
          coverPath: coverPath !== editing.cover_path ? editing.cover_path : null,
        }),
      }).catch(() => undefined);
    }
    if (stored) clearResumeState(userId, stored);
  }

  type Shared = { artist: string; description: string; category: string; tags: string[]; cover: File | null };

  // Uploads several files one after another. Title, artist and cover come from each file's own tag.
  async function saveMany(files: File[], shared: Shared) {
    const usable = files.filter((file) => supportedMimeTypes.has(file.type) && file.size <= MAX_FILE_SIZE);
    const failed = files.filter((file) => !usable.includes(file)).map((file) => file.name);
    if (!usable.length) {
      setUploadStatus(null);
      setError('لا يوجد بين الملفات المختارة ملف مدعوم وأقل من 50 ميجابايت.');
      return;
    }

    setBusy(true);
    let done = 0;
    const skipped: string[] = [];
    for (let index = 0; index < usable.length; index += 1) {
      const file = usable[index];
      setBatch(`ملف ${index + 1} من ${usable.length}`);
      setUploadProgress(0);
      setUploadStatus('جاري تجهيز الملف...');
      try {
        if (await alreadyUploaded(file)) {
          skipped.push(file.name);
          continue;
        }
        const tag = await readId3(file).catch(() => null);
        const fromName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        let title = (tag?.title || fromName).slice(0, 120);
        if (title.length < 2) title = 'نشيد بدون عنوان';
        const picture = tag?.picture && tag.picture.data.byteLength <= MAX_COVER_SIZE
          ? new Blob([tag.picture.data as BlobPart], { type: tag.picture.mime })
          : null;
        await saveOne({
          title,
          artist: shared.artist || tag?.artist || '',
          description: shared.description,
          category: shared.category,
          tags: shared.tags,
          mediaFile: file,
          coverBlob: shared.cover ?? picture,
        });
        done += 1;
      } catch {
        failed.push(file.name);
      }
    }
    setBatch(null);

    if (!failed.length && !skipped.length) {
      window.location.href = '/my-tracks?uploaded=1';
      return;
    }
    setBusy(false);
    setUploadStatus(null);
    const notes = [`تم رفع ${done} من ${files.length}.`];
    if (skipped.length) notes.push(`تخطّينا ${skipped.length} موجودة على الموقع من قبل: ${skipped.join('، ')}.`);
    if (failed.length) notes.push(`تعذّر رفع: ${failed.join('، ')}. اختر هذه الملفات مرة أخرى لإعادة المحاولة.`);
    setError(notes.join(' '));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setUploadProgress(0);
    setUploadStatus('جاري تجهيز الملف...');

    const form = new FormData(event.currentTarget);
    const artist = String(form.get('artist') ?? '').trim().slice(0, 120);
    const description = String(form.get('description') ?? '').trim();
    const category = String(form.get('category') ?? '').trim();
    const tags = String(form.get('tags') ?? '').split(/[,،]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 12);
    const files = form.getAll('media').filter((item): item is File => item instanceof File && item.size > 0);
    const coverInput = form.get('cover');
    const cover = coverInput instanceof File && coverInput.size > 0 ? coverInput : null;

    if (description.length > 2000) return setError('الوصف طويل جدًا.');
    if (cover && (!coverTypes.has(cover.type) || cover.size > MAX_COVER_SIZE)) {
      return setError('الغلاف يجب أن يكون JPG أو PNG أو WebP وأقل من 5 ميجابايت.');
    }

    if (!editing && files.length > 1) {
      await saveMany(files, { artist, description, category, tags, cover });
      return;
    }

    const title = String(form.get('title') ?? '').trim();
    const mediaFile = files[0] ?? null;
    if (title.length < 2 || title.length > 120) return setError('العنوان يجب أن يكون بين حرفين و120 حرفًا.');
    if (!editing && !mediaFile) return setError('اختر ملفًا صوتيًا أو فيديو.');
    if (mediaFile && !supportedMimeTypes.has(mediaFile.type)) return setError('نوع الملف غير مدعوم. استخدم ملفًا صوتيًا أو MP4 أو WebM أو MOV.');
    if (mediaFile && mediaFile.size > MAX_FILE_SIZE) return setError('حجم الملف يجب ألا يتجاوز 50 ميجابايت.');

    setBusy(true);
    try {
      if (!editing && mediaFile && await alreadyUploaded(mediaFile)) {
        setUploadStatus(null);
        setError('هذا الملف موجود على الموقع من قبل، فلم يُرفع مرة أخرى.');
        setBusy(false);
        return;
      }
      await saveOne({ title, artist, description, category, tags, mediaFile, coverBlob: cover });
      window.location.href = editing ? '/my-tracks?edited=1' : '/my-tracks?uploaded=1';
    } catch {
      setError('تعذر حفظ الملف. إذا انقطع الاتصال أثناء الرفع، اختر الملف نفسه مرة أخرى لاستكماله.');
      setUploadStatus('توقف الرفع مؤقتًا. يمكنك المحاولة مرة أخرى بنفس الملف.');
      setBusy(false);
    }
  }

  return (
    <form className="stack-form" onSubmit={handleSubmit}>
      {error ? <div className="form-alert">{error}</div> : null}
      {count > 1 ? (
        <div className="form-alert form-success">اخترت {count} ملفات: العنوان والمنشد والغلاف تُقرأ من بيانات كل ملف، وإن لم توجد يُستخدم اسم الملف عنوانًا.</div>
      ) : (
        <label><span>العنوان</span><input name="title" defaultValue={editing?.title} required minLength={2} maxLength={120} placeholder="ما اسم هذا الملف؟" /></label>
      )}
      <label><span>المنشد</span><input name="artist" defaultValue={editing?.artist ?? ''} maxLength={120} placeholder="اسم المنشد أو الفرقة (اختياري)" /></label>
      <label>
        <span>{editing ? 'تغيير الملف الصوتي أو الفيديو (اختياري)' : 'الملف الصوتي أو الفيديو'}</span>
        <input name="media" type="file" accept="audio/*,video/mp4,video/webm,video/quicktime" required={!editing} multiple={!editing} onChange={(event) => setCount(event.currentTarget.files?.length ?? 0)} />
        <small>{editing ? 'اتركه فارغًا للاحتفاظ بالملف الحالي. ' : 'يمكنك اختيار عدة ملفات مرة واحدة. '}الحد الأقصى 50 ميجابايت للملف.</small>
      </label>
      <details>
        <summary>تفاصيل إضافية (اختيارية)</summary>
        <div className="stack-form">
          <label><span>التصنيف</span><select name="category" defaultValue={editing?.category ?? ''}><option value="">بدون تصنيف</option><option>بودكاست</option><option>قصة</option><option>تاريخ</option><option>ثقافة</option><option>وثائقي</option><option>إنشاد</option><option>فيديو</option><option>أخرى</option></select></label>
          <label><span>الوسوم</span><input name="tags" defaultValue={editing?.tags?.join('، ') ?? ''} maxLength={240} placeholder="مثال: قصة، تاريخ" /></label>
          <label><span>الوصف</span><textarea name="description" defaultValue={editing?.description ?? ''} maxLength={2000} placeholder="نبذة قصيرة عن المحتوى" /></label>
          <label><span>الغلاف</span><input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /><small>{editing ? 'اتركه فارغًا للاحتفاظ بالغلاف الحالي.' : 'يمكنك تركه فارغًا.'}</small></label>
        </div>
      </details>
      {busy || uploadStatus ? (
        <div className="upload-progress-box" aria-live="polite">
          <div className="upload-progress-copy"><strong>{batch ? `${batch} — ` : ''}{uploadStatus || 'جاري الرفع...'}</strong><span>{uploadProgress}%</span></div>
          <div className="upload-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress}><span style={{ width: `${uploadProgress}%` }} /></div>
        </div>
      ) : null}
      <button className="button button-dark button-wide" type="submit" disabled={busy}>
        {busy ? 'جاري الحفظ...' : editing ? 'حفظ التعديل' : isAdmin ? 'ارفع وانشر مباشرة' : 'ارفع للمراجعة'}
      </button>
    </form>
  );
}
