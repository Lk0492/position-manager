/** The measurement plane is decorative; the skip control is a real keyboard-accessible button. */
export function OpeningInk() {
  return <>
    <div className="draft-layer" aria-hidden="true" />
    <button className="draft-skip" type="button" data-draft-skip>跳过绘制 <kbd>Esc</kbd></button>
  </>;
}
