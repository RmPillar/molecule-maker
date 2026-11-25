import EventEmitter from "./EventEmitter";

export default class Sizes extends EventEmitter<{ resize: void }> {
  width = 0;
  height = 0;
  aspectRatio = 1;
  pixelRatio = 1;

  constructor() {
    super();

    this.measure();
    window.addEventListener("resize", this.onResize);
  }

  private measure() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.aspectRatio = this.width / this.height;
    this.pixelRatio = Math.min(window.devicePixelRatio, 2);
  }

  private onResize = () => {
    this.measure();
    this.trigger("resize");
  };

  destroy() {
    window.removeEventListener("resize", this.onResize);
    this.removeAllListeners();
  }
}
