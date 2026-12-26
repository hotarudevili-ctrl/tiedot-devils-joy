import React, { useState } from 'react';
import { Archive, Download, Upload, ShieldCheck, AlertTriangle, X } from 'lucide-react';

const TABLES = ['origins', 'factions', 'locations', 'characters', 'lore_entries', 'comments'];
const RESTORE_TABLES = ['origins', 'factions', 'locations', 'characters', 'lore_entries'];
const MAX_BACKUP_BYTES = 70 * 1024 * 1024;

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function readAllRows(supabase, table) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(offset, offset + pageSize - 1);
    if (error) throw new Error('Không thể đọc bảng ' + table + ': ' + error.message);
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

function storagePathFromUrl(url) {
  if (!url) return null;
  const marker = '/storage/v1/object/public/character-cards/';
  const index = url.indexOf(marker);
  if (index < 0) return null;
  try { return decodeURIComponent(url.slice(index + marker.length).split('?')[0]); }
  catch { return url.slice(index + marker.length).split('?')[0]; }
}

function downloadJson(data) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tiedot-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function BackupManager({ supabase, owner }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);

  if (!owner || !supabase) return null;

  async function exportBackup() {
    setBusy(true); setError(''); setStatus('Đang thu thập hồ sơ và bình luận…');
    try {
      const tables = {};
      for (const table of TABLES) {
        setStatus('Đang sao lưu ' + table + '…');
        tables[table] = await readAllRows(supabase, table);
      }

      const imagePaths = [...new Set((tables.characters || []).map(row => storagePathFromUrl(row.avatar_url)).filter(Boolean))];
      const images = [];
      let totalBytes = 0;
      for (let i = 0; i < imagePaths.length; i++) {
        const path = imagePaths[i];
        setStatus('Đang sao lưu ảnh ' + (i + 1) + '/' + imagePaths.length + '…');
        const { data: blob, error: downloadError } = await supabase.storage.from('character-cards').download(path);
        if (downloadError) throw new Error('Không tải được ảnh ' + path + ': ' + downloadError.message);
        totalBytes += blob.size;
        if (totalBytes > MAX_BACKUP_BYTES) {
          throw new Error('Tổng ảnh vượt quá 70 MB. Hãy giảm dung lượng ảnh rồi tạo bản sao lưu; chưa có tệp nào được tải xuống.');
        }
        images.push({ path, type: blob.type || 'application/octet-stream', base64: toBase64(await blob.arrayBuffer()) });
      }

      const backup = {
        format: 'tiedot-devils-joy-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        tables,
        storage: { bucket: 'character-cards', images },
        notes: ['Bản sao lưu bao gồm dữ liệu và ảnh thẻ nhân vật.', 'Bình luận được lưu trong tệp nhưng không tự nhập lại khi khôi phục vì mỗi bình luận gắn với tài khoản tác giả.']
      };
      downloadJson(backup);
      setStatus('Đã tạo bản sao lưu. Hãy giữ tệp JSON ở nơi an toàn bên ngoài website.');
    } catch (e) {
      setError(e.message || 'Không thể tạo bản sao lưu.');
      setStatus('');
    } finally { setBusy(false); }
  }

  async function restoreBackup() {
    if (!file) { setError('Hãy chọn tệp sao lưu JSON trước.'); return; }
    setBusy(true); setError(''); setStatus('Đang kiểm tra tệp sao lưu…');
    try {
      const backup = JSON.parse(await file.text());
      if (backup.format !== 'tiedot-devils-joy-backup' || backup.version !== 1 || !backup.tables) {
        throw new Error('Tệp không đúng định dạng sao lưu Tiedot hoặc phiên bản không được hỗ trợ.');
      }
      const summary = RESTORE_TABLES.map(table => (backup.tables[table] || []).length + ' ' + table).join(', ');
      const imageCount = backup.storage?.images?.length || 0;
      const confirmed = window.confirm('Khôi phục dữ liệu từ bản sao lưu ngày ' + (backup.exportedAt || 'không rõ') + '?\n\n' + summary + '\n' + imageCount + ' ảnh.\n\nDữ liệu trùng ID sẽ được cập nhật. Mục mới hiện có trên website sẽ không bị xóa. Bình luận không được nhập tự động.');
      if (!confirmed) { setStatus('Đã hủy khôi phục.'); setBusy(false); return; }

      for (const table of RESTORE_TABLES) {
        const rows = backup.tables[table] || [];
        for (let i = 0; i < rows.length; i += 100) {
          setStatus('Đang khôi phục ' + table + ' (' + Math.min(i + 100, rows.length) + '/' + rows.length + ')…');
          const { error: upsertError } = await supabase.from(table).upsert(rows.slice(i, i + 100), { onConflict: 'id' });
          if (upsertError) throw new Error('Lỗi khi khôi phục ' + table + ': ' + upsertError.message);
        }
      }

      const images = backup.storage?.images || [];
      for (let i = 0; i < images.length; i++) {
        const image = images[i];
        setStatus('Đang khôi phục ảnh ' + (i + 1) + '/' + images.length + '…');
        const binary = atob(image.base64);
        const bytes = new Uint8Array(binary.length);
        for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
        const blob = new Blob([bytes], { type: image.type || 'application/octet-stream' });
        const { error: uploadError } = await supabase.storage.from('character-cards').upload(image.path, blob, { upsert: true, contentType: image.type || 'application/octet-stream', cacheControl: '3600' });
        if (uploadError) throw new Error('Đã khôi phục dữ liệu nhưng ảnh ' + image.path + ' chưa tải lên được: ' + uploadError.message);
        const characterId = image.path.split('/')[0];
        const { data: publicData } = supabase.storage.from('character-cards').getPublicUrl(image.path);
        const { error: imageLinkError } = await supabase.from('characters').update({ avatar_url: publicData.publicUrl }).eq('id', characterId);
        if (imageLinkError) throw new Error('Ảnh đã tải lên nhưng chưa liên kết được với hồ sơ ' + characterId + ': ' + imageLinkError.message);
      }
      const commentCount = (backup.tables.comments || []).length;
      setStatus('Khôi phục hoàn tất. Bình luận trong tệp (' + commentCount + ') đã được giữ lại trong bản sao lưu nhưng không nhập tự động để bảo toàn quyền tác giả. Tải lại trang để xem dữ liệu.');
    } catch (e) {
      setError(e.message || 'Không thể khôi phục bản sao lưu.');
      setStatus('');
    } finally { setBusy(false); }
  }

  return <>
    <button className="backup-open-btn" onClick={() => { setOpen(true); setError(''); setStatus(''); }} title="Sao lưu và khôi phục">
      <Archive size={16}/> <span>Sao lưu</span>
    </button>
    {open && <div className="modal-backdrop backup-backdrop" onClick={() => !busy && setOpen(false)}>
      <section className="modal backup-modal" onClick={e => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={() => !busy && setOpen(false)}><X size={18}/></button>
        <span className="eyebrow">OWNER WORKSPACE · DATA SAFETY</span>
        <h2>Sao lưu & khôi phục</h2>
        <p className="backup-intro">Tạo một tệp JSON chứa hồ sơ, xuất thân, thế lực, địa điểm, tư liệu, bình luận và ảnh thẻ nhân vật. Tệp được tải về thiết bị của bạn, không lưu công khai trên website.</p>
        <div className="backup-action-card">
          <div className="backup-action-icon"><Download size={19}/></div>
          <div><b>Tạo bản sao lưu</b><small>Xuất dữ liệu và ảnh đang được liên kết với hồ sơ nhân vật.</small></div>
          <button className="primary-btn" disabled={busy} onClick={exportBackup}>{busy ? 'Đang làm…' : 'Tải bản sao lưu'}</button>
        </div>
        <div className="backup-action-card">
          <div className="backup-action-icon"><Upload size={19}/></div>
          <div className="backup-restore-copy"><b>Khôi phục từ tệp</b><small>Chọn tệp JSON đã xuất trước đó. Dữ liệu trùng ID sẽ được cập nhật, dữ liệu mới không bị xóa.</small>
            <label className="backup-file-label">Chọn tệp sao lưu<input type="file" accept="application/json,.json" disabled={busy} onChange={e => { setFile(e.target.files?.[0] || null); setError(''); }}/></label>
            {file && <small className="backup-selected-file">{file.name}</small>}
          </div>
          <button className="primary-btn" disabled={busy || !file} onClick={restoreBackup}>Khôi phục</button>
        </div>
        <div className="backup-warning"><AlertTriangle size={17}/><span>Khôi phục sẽ ghi đè các hồ sơ có cùng ID. Hãy tạo bản sao lưu mới trước khi khôi phục. Bình luận được xuất ra nhưng không tự nhập lại vì cần bảo toàn tài khoản tác giả.</span></div>
        {status && <div className="backup-status"><ShieldCheck size={16}/><span>{status}</span></div>}
        {error && <div className="backup-error">{error}</div>}
        <p className="backup-footnote">Bản sao lưu là tệp riêng trên thiết bị. Hãy giữ thêm một bản ở nơi an toàn khác; website không thể tự bảo vệ tệp nếu thiết bị của bạn bị mất.</p>
      </section>
    </div>}
  </>;
}
