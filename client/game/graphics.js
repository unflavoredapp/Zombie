// What draws the picture on this machine, as the browser names it; '' when it does not say
export function graphicsName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl?.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}
/** graphics that are part of the processor, or none at all */
export const slowGraphics = (name = graphicsName()) =>
  /swiftshader|llvmpipe|basic render|mali|adreno|powervr/i.test(name) || (/intel/i.test(name) && !/arc.*[ab]\d{3}/i.test(name)) || /radeon(\(tm\))?( vega \d+)? graphics/i.test(name);
