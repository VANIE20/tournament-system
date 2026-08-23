export default function FooterNote() {
  return (
    <div className="footer-note">
      Data is stored per-tournament and shared between everyone who opens this link. Admin mode is a client-side
      view toggle for convenience — it is not secure access control. Anyone with this link could switch to Admin
      in their browser, so a real deploy needs server-side login before admin actions are trusted.
    </div>
  )
}
