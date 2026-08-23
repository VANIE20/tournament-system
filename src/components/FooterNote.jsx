const VERSES = [
  '"I can do all things through Christ who strengthens me." — Philippians 4:13',
  '"Whatever you do, work at it with all your heart, as working for the Lord." — Colossians 3:23',
  '"Let us not become weary in doing good, for at the proper time we will reap a harvest." — Galatians 6:9',
  '"Do you not know that in a race all the runners run, but only one gets the prize? Run in such a way as to get the prize." — 1 Corinthians 9:24',
  '"Have I not commanded you? Be strong and courageous. Do not be afraid; do not be discouraged." — Joshua 1:9',
  '"Commit to the Lord whatever you do, and he will establish your plans." — Proverbs 16:3',
]

export default function FooterNote() {
  const verse = VERSES[Math.floor(Math.random() * VERSES.length)]
  return <div className="footer-note">{verse}</div>
}