export interface ImageFrameOptions {
  /** Only images inside this element open the frame. Default: `document`. */
  container?: Element | Document;
  /** Selector for images that open the frame. Images inside `<a>` are skipped. Default: `'img'`. */
  selector?: string;
  /** Ancestor selector that forms one gallery. `null` = every matching image in `container`. Default: `null`. */
  group?: string | null;
  /** Show the zoom toggle. Default: `true`. */
  zoom?: boolean;
}

declare class ImageFrame {
  constructor(options?: ImageFrameOptions);
  readonly el: HTMLDivElement;
  readonly isOpen: boolean;
  readonly index: number;
  open(img: HTMLImageElement): void;
  close(): void;
  prev(): void;
  next(): void;
  destroy(): void;
}

export = ImageFrame;
