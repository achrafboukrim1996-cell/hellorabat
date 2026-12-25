// First visit only: the brand colour covers the page, with a horseshoe arch that opens onto the photo.
const script = `try{if(!sessionStorage.getItem("hellorabat-seen")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.setItem("hellorabat-seen","1");document.documentElement.dataset.opening=""}}catch(e){}`;

export default function Opening() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <div className="opening" aria-hidden="true">
        <svg viewBox="-500 -500 1000 1000" preserveAspectRatio="xMidYMid slice">
          <path
            fillRule="evenodd"
            d="M-6000-6000H6000V6000H-6000ZM-107 165V42C-107 27 -100 13 -88 2C-102 -15 -108 -33 -108 -55C-108 -105 -62 -131 0 -160C62 -131 108 -105 108 -55C108 -33 102 -15 88 2C100 13 107 27 107 42V165Z"
          />
        </svg>
      </div>
    </>
  );
}
