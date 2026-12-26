function uploadPhoto(user, req) {
  const bytes = Utilities.base64Decode(req.base64);
  const blob = Utilities.newBlob(bytes, req.mime || 'image/jpeg', req.name || ('photo_' + Date.now() + '.jpg'));
  if (blob.getBytes().length > 5 * 1024 * 1024) throw new Error('Foto > 5MB');
  const folder = DRIVE_ROOT ? DriveApp.getFolderById(DRIVE_ROOT) : DriveApp.getRootFolder();
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return savePhotos(req.reportId, [{ fieldKey: req.fieldKey, fileId: file.getId(), url: file.getUrl(), size: blob.getBytes().length, mime: blob.getContentType() }])[0];
}

function savePhotos(reportId, photos) {
  const payload = photos.map(function (p) {
    return { report_id: reportId, field_key: p.fieldKey, drive_file_id: p.fileId, file_url: p.url, size_bytes: p.size, mime: p.mime };
  });
  return fetchSupabase('/rest/v1/report_photos', { method: 'POST', body: payload });
}
