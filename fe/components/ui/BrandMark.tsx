/** ST Technology monogram. Takes its colour from the text colour. */
export default function BrandMark({ className = 'h-5 w-auto' }: { className?: string }) {
    return (
        <svg className={className} viewBox="54 54 1161 566" fill="currentColor" role="img" aria-label="ST Technology">
            <path d="M190 54H645L549 171Q545 176 539 176H244Q208 198 208 218V234Q208 252 244 275H606Q615 275 622 282L711 372Q719 380 719 392V502Q719 513 711 521L622 612Q614 620 604 620H54L148 504Q152 498 159 498H553Q590 480 590 460V438Q590 418 553 397H189Q183 397 178 392L86 298Q77 289 77 278V172Q77 162 85 154L176 61Q182 54 190 54Z" />
            <path d="M711 54H1215L1120 171Q1116 176 1110 176H956V620H826V176H609Z" />
        </svg>
    );
}
