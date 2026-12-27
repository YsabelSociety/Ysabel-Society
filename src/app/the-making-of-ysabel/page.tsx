import type { Metadata } from "next";
import Header from "../components/Header/Header";
import Film from "./Film";
import styles from "./film.module.css";

const title = "The Making of Ysabel";
const description = "Meet the people who built Ysabel Society, from the first drawings to opening night on the rooftop in Prishtina. Watch the documentary with English subtitles.";
const url = "https://ysabelsociety.com/the-making-of-ysabel";
const image = "https://ysabelsociety.com/films/ysabel-share-v1.jpg";

export const metadata: Metadata = {
  title: title + " | Ysabel Society",
  description,
  alternates: { canonical: url },
  openGraph: {
    type: "video.movie", title, description, url, siteName: "Ysabel Society",
    images: [{ url: image, width: 1200, height: 630, alt: title }],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function DocumentaryPage() {
  return (
    <div className={styles.page}>
      <Header />
      <Film />
    </div>
  );
}
