import type { Metadata } from "next";
import Header from "../components/Header/Header";
import Film from "./Film";
import PlayCount from "./PlayCount";
import styles from "./film.module.css";

const title = "The Making of Ysabel";
const description = "Meet the people who built Ysabel Society, from the first drawings to opening night on the rooftop in Prishtina. Watch the documentary with English subtitles.";
const url = "https://ysabelsociety.com/the-making-of-ysabel";
const image = {
  url: "https://ysabelsociety.com/films/ysabel-share-v2.jpg",
  type: "image/jpeg",
  width: 1200,
  height: 630,
  alt: "The Making of Ysabel — a figure in red beneath the glass roof of Ysabel Society.",
};

export const metadata: Metadata = {
  title: title + " | Ysabel Society",
  description,
  alternates: { canonical: url },
  openGraph: {
    type: "video.movie", title, description, url, siteName: "Ysabel Society",
    images: [image],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function DocumentaryPage() {
  return (
    <div className={styles.page}>
      <Header />
      <Film />
      <section id="tribute" className={styles.tribute} aria-label="Acknowledgements">
        <a className={styles.read} href="#tribute" aria-label="Read the dedication">
          <svg width="24" height="14" viewBox="0 0 24 14" fill="none" aria-hidden="true">
            <path d="m2 2 10 9L22 2" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </a>
        <PlayCount />
        <p className={styles.dedication}>
          This documentary is a tribute to everyone who contributed to the creation of Ysabel and to those who continue to shape its story today.
        </p>
        <p>
          To our architects, contractors, artisans and creative partners, thank you for believing in what once seemed impossible and bringing it to life with extraordinary dedication.
        </p>
        <p>
          To our team, thank you for giving Ysabel its soul, for the countless hours behind the scenes and the warmth you bring to every guest, every day.
        </p>
        <p>
          And to our clients and guests, thank you for your trust, your honesty, and for choosing Ysabel as the setting for so many of your most cherished moments. You continue to shape who we are and who we aspire to become.
        </p>
      </section>
    </div>
  );
}
