export const MOFFU_LOGO_URL = 'https://www.moffu.pro/images/logo-transparent.png';

export function moffuEmailLogo(width = 120): string {
  return `<img src="${MOFFU_LOGO_URL}" alt="Moffu" width="${width}" style="display:block;width:${width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;" />`;
}
