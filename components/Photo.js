import Image from "next/image";

// A photo of an apartment (from the database) or of the site (imported file): both carry their size and blurred preview
export default function Photo({ photo, alt, fill, ...props }) {
  const size = fill ? { fill } : { width: photo.width, height: photo.height };
  return <Image src={photo.src} alt={alt} {...size} placeholder="blur" blurDataURL={photo.blurDataURL} {...props} />;
}
