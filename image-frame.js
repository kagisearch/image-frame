/*!
 * image-frame — a tiny, dependency-free image lightbox.
 * Works as a classic <script> (window.ImageFrame) or as an import.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ImageFrame = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SWIPE_THRESHOLD = 80;

  function icon(paths) {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }

  var ICONS = {
    zoomIn: icon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35M11 8v6M8 11h6"/>'),
    zoomOut: icon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35M8 11h6"/>'),
    close: icon('<path d="M18 6L6 18M6 6l12 12"/>'),
    prev: icon('<path d="M15 18l-6-6 6-6"/>'),
    next: icon('<path d="M9 18l6-6-6-6"/>')
  };

  var TEMPLATE =
    '<div class="image-frame-overlay" data-image-frame="close"></div>' +
    '<div class="image-frame-count"><span class="image-frame-current"></span>/<span class="image-frame-total"></span></div>' +
    '<div class="image-frame-toolbar">' +
      '<button type="button" class="image-frame-button image-frame-zoom-in" aria-label="Zoom in">' + ICONS.zoomIn + '</button>' +
      '<button type="button" class="image-frame-button image-frame-zoom-out" aria-label="Zoom out" hidden>' + ICONS.zoomOut + '</button>' +
      '<button type="button" class="image-frame-button" data-image-frame="close" aria-label="Close">' + ICONS.close + '</button>' +
    '</div>' +
    '<div class="image-frame-content"><div class="image-frame-content-inner"></div></div>' +
    '<button type="button" class="image-frame-button image-frame-prev" aria-label="Previous image">' + ICONS.prev + '</button>' +
    '<button type="button" class="image-frame-button image-frame-next" aria-label="Next image">' + ICONS.next + '</button>';

  class ImageFrame {
    /**
     * @param {object} [options]
     * @param {Element|Document} [options.container=document] Only images inside it open the frame.
     * @param {string} [options.selector='img'] Which images open the frame. Images inside <a> are skipped.
     * @param {string|null} [options.group=null] Ancestor selector that forms one gallery; null = whole container.
     * @param {boolean} [options.zoom=true] Show the zoom toggle.
     */
    constructor(options) {
      options = options || {};
      this.container = options.container || document;
      this.selector = options.selector || 'img';
      this.group = options.group || null;
      this.isOpen = false;
      this.zoomed = false;
      this.images = [];
      this.index = 0;
      this.trigger = null;
      this.swipe = { blocked: false, startX: 0, startY: 0, endX: 0, endY: 0 };
      this.drag = null;

      var el = document.createElement('div');
      el.className = 'image-frame';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Image preview');
      el.innerHTML = TEMPLATE;
      this.el = el;
      this.content = el.querySelector('.image-frame-content');
      this.inner = el.querySelector('.image-frame-content-inner');
      this.currentCount = el.querySelector('.image-frame-current');
      this.totalCount = el.querySelector('.image-frame-total');
      this.prevButton = el.querySelector('.image-frame-prev');
      this.nextButton = el.querySelector('.image-frame-next');
      this.zoomInButton = el.querySelector('.image-frame-zoom-in');
      this.zoomOutButton = el.querySelector('.image-frame-zoom-out');
      this.zoomEnabled = options.zoom !== false;
      if (!this.zoomEnabled) {
        this.zoomInButton.remove();
        this.zoomOutButton.remove();
      }

      this._onContainerClick = this._onContainerClick.bind(this);
      this._onFrameClick = this._onFrameClick.bind(this);
      this._onKeydown = this._onKeydown.bind(this);
      this._onTouchStart = this._onTouchStart.bind(this);
      this._onTouchMove = this._onTouchMove.bind(this);
      this._onTouchEnd = this._onTouchEnd.bind(this);
      this._onMouseDown = this._onMouseDown.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseUp = this._onMouseUp.bind(this);

      el.addEventListener('click', this._onFrameClick);
      el.addEventListener('touchstart', this._onTouchStart);
      el.addEventListener('touchmove', this._onTouchMove);
      el.addEventListener('touchend', this._onTouchEnd);
      this.content.addEventListener('mousedown', this._onMouseDown);
      this.content.addEventListener('mousemove', this._onMouseMove);
      this.content.addEventListener('mouseup', this._onMouseUp);
      this.content.addEventListener('mouseleave', this._onMouseUp);
      this.container.addEventListener('click', this._onContainerClick);

      document.body.appendChild(el);
    }

    /** Open the frame on `img`, with the other images of its group as the gallery. */
    open(img) {
      var scope = this.group ? img.closest(this.group) : this.container;
      var list = scope
        ? Array.prototype.filter.call(scope.querySelectorAll(this.selector), function (el) { return !el.closest('a'); })
        : [];
      var index = list.indexOf(img);
      if (index === -1) {
        list = [img];
        index = 0;
      }

      this.images = list.map(function (el) { return { src: el.currentSrc || el.src, alt: el.alt }; });
      this.trigger = img;

      if (!this.isOpen) {
        this.isOpen = true;
        this._previousOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        document.addEventListener('keydown', this._onKeydown);
        this.el.classList.add('is-open');
      }
      this._show(index);
      this.el.querySelector('[data-image-frame="close"].image-frame-button').focus();
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this._setZoom(false);
      this.el.classList.remove('is-open');
      this.inner.replaceChildren();
      document.documentElement.style.overflow = this._previousOverflow;
      document.removeEventListener('keydown', this._onKeydown);
      if (this.trigger && this.trigger.focus) this.trigger.focus();
      this.trigger = null;
    }

    prev() {
      if (this.index > 0) this._show(this.index - 1);
    }

    next() {
      if (this.index < this.images.length - 1) this._show(this.index + 1);
    }

    /** Remove all listeners and the frame's DOM. */
    destroy() {
      this.close();
      this.container.removeEventListener('click', this._onContainerClick);
      this.el.remove();
    }

    _show(index) {
      var data = this.images[index];
      var img = new Image();
      img.src = data.src;
      img.alt = data.alt || '';
      this.index = index;
      this.inner.replaceChildren(img);
      this.currentCount.textContent = index + 1;
      this.totalCount.textContent = this.images.length;
      this.prevButton.hidden = index === 0;
      this.nextButton.hidden = index === this.images.length - 1;
    }

    _setZoom(on) {
      this.zoomed = on;
      this.el.classList.toggle('is-zoomed', on);
      this.content.style.cursor = '';
      if (!this.zoomEnabled) return;
      this.zoomInButton.hidden = on;
      this.zoomOutButton.hidden = !on;
      if (this.isOpen) (on ? this.zoomOutButton : this.zoomInButton).focus();
    }

    _onContainerClick(e) {
      var img = e.target.closest && e.target.closest(this.selector);
      if (!img || this.isOpen || img.closest('a') || !this.container.contains(img)) return;
      e.preventDefault();
      this.open(img);
    }

    _onFrameClick(e) {
      var t = e.target;
      if (t.closest('[data-image-frame="close"]')) this.close();
      else if (t.closest('.image-frame-prev')) this.prev();
      else if (t.closest('.image-frame-next')) this.next();
      else if (t.closest('.image-frame-zoom-in')) this._setZoom(true);
      else if (t.closest('.image-frame-zoom-out')) this._setZoom(false);
    }

    _onKeydown(e) {
      if (e.key === 'Escape') {
        if (this.zoomed) this._setZoom(false);
        else this.close();
      } else if (e.key === 'ArrowLeft') {
        this.prev();
      } else if (e.key === 'ArrowRight') {
        this.next();
      }
    }

    _isImageTarget(t) {
      return t === this.inner || t.parentNode === this.inner;
    }

    _onTouchStart(e) {
      var s = this.swipe;
      // A pinch-zoom must not be read as a swipe.
      if (e.touches.length > 1) s.blocked = true;
      if (s.blocked || this.zoomed || !this._isImageTarget(e.target)) return;
      s.startX = s.endX = e.touches[0].pageX;
      s.startY = s.endY = e.touches[0].pageY;
    }

    _onTouchMove(e) {
      if (!this._isImageTarget(e.target)) return;
      this.swipe.endX = e.touches[0].pageX;
      this.swipe.endY = e.touches[0].pageY;
    }

    _onTouchEnd(e) {
      var s = this.swipe;
      if (s.blocked) {
        setTimeout(function () { s.blocked = false; }, 500);
        return;
      }
      if (this.zoomed || !this._isImageTarget(e.target)) return;
      var dx = s.startX - s.endX;
      var dy = s.startY - s.endY;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= SWIPE_THRESHOLD) {
        if (dx > 0) this.next();
        else this.prev();
      }
    }

    _onMouseDown(e) {
      if (!this.zoomed) return;
      this.drag = { x: e.clientX, y: e.clientY, left: this.inner.scrollLeft, top: this.inner.scrollTop };
      this.content.style.cursor = 'grabbing';
    }

    _onMouseMove(e) {
      if (!this.drag || !this.zoomed) return;
      e.preventDefault();
      this.inner.scrollLeft = this.drag.left + (this.drag.x - e.clientX);
      this.inner.scrollTop = this.drag.top + (this.drag.y - e.clientY);
    }

    _onMouseUp() {
      if (!this.zoomed) return;
      this.drag = null;
      this.content.style.cursor = '';
    }
  }

  return ImageFrame;
});
