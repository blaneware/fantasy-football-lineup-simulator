export function imageFromClipboard(data: DataTransfer | null): File | null {
  if (!data) return null
  const fromFiles = [...data.files].find((file) => file.type.startsWith('image/'))
  if (fromFiles) return fromFiles
  const item = [...data.items].find((entry) => entry.type.startsWith('image/'))
  return item?.getAsFile() ?? null
}
