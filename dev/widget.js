// The DEV build loads this in the extension's isolated world before content.js.
globalThis.piqoDevWidget = (() => {
  let page, dismissed = false, played = false;

  function navigate(url) {
    if (url === page) return;
    page = url;
    dismissed = played = false;
  }

  function mount(wrapper, openWidget, preview) {
    if (dismissed) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const scene = preview?.scene;
    const image = preview?.image ?? chrome.runtime.getURL('sidebar/assets/logo-character.png');
    const font = preview ? '' : chrome.runtime.getURL('sidebar/YekanBakhFaNum-Bold.woff2');
    wrapper.innerHTML = `
      <style>
        ${font ? `@font-face{font-family:PiqoWidget;src:url("${font}");font-weight:700;font-display:swap}` : ''}
        #piqo-widget-container {
          width:60px; height:54px; padding:0; margin:0; border:0; overflow:visible;
          user-select:none; touch-action:none; transform-origin:right center;
        }
        #piqo-widget-container.piqo-left { right:auto; left:0; transform-origin:left center }
        #piqo-widget-container button {
          all:unset; box-sizing:border-box; display:grid; place-items:center; cursor:pointer;
          touch-action:none; -webkit-tap-highlight-color:transparent;
        }
        #piqo-widget-container button:focus-visible {outline:2px solid #008d67;outline-offset:2px}
        #piqo-widget-container #piqo-main-btn {width:60px;height:54px;border-radius:27px 0 0 27px}
        #piqo-widget-container.piqo-left #piqo-main-btn {border-radius:0 27px 27px 0}
        #piqo-widget-container .piqo-tools {
          position:absolute; right:100%; top:0; padding:0 6px; height:54px;
          display:grid; gap:4px; opacity:0; visibility:hidden;
          transition:opacity .16s,visibility .16s;
        }
        #piqo-widget-container.piqo-left .piqo-tools {left:100%;right:auto}
        #piqo-widget-container:is(:hover,:has(:focus-visible),.piqo-dragging) .piqo-tools {
          opacity:1; visibility:visible;
        }
        #piqo-widget-container .piqo-tools button {
          width:25px;height:25px;border-radius:50%;color:#46544e;background:white;
          box-shadow:0 1px 4px #082e231c,0 0 0 1px #12251b0d;
        }
        #piqo-widget-container .piqo-tools svg {display:block;width:14px;height:14px;pointer-events:none}
        #piqo-widget-container #piqo-close:hover {background:#fff2f1;color:#c43731}
        #piqo-widget-container #piqo-grab {cursor:grab}
        #piqo-widget-container #piqo-grab:hover {background:#e5fff2;color:#006444}
        #piqo-widget-container.piqo-dragging button {cursor:grabbing}
        @media(prefers-reduced-motion:reduce){#piqo-widget-container .piqo-tools{transition:none}}
      </style>
      <button id="piqo-main-btn" type="button" aria-expanded="false" aria-label="باز کردن پیکو و مقایسه قیمت"><span></span></button>
      <div class="piqo-tools">
        <button type="button" id="piqo-close" aria-label="بستن موقت پیکو" title="بستن موقت پیکو">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/></svg>
        </button>
        <button type="button" id="piqo-grab" aria-label="جابه‌جایی پیکو با کشیدن یا کلیدهای جهت" title="جابه‌جایی پیکو">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="3" r="1.4"/><circle cx="5.5" cy="8" r="1.4"/><circle cx="5.5" cy="13" r="1.4"/>
            <circle cx="10.5" cy="3" r="1.4"/><circle cx="10.5" cy="8" r="1.4"/><circle cx="10.5" cy="13" r="1.4"/>
          </svg>
        </button>
      </div>`;

    const button = wrapper.querySelector('#piqo-main-btn');
    const grip = wrapper.querySelector('#piqo-grab');
    const art = button.firstElementChild.attachShadow({mode:'open'});
    art.innerHTML = `
      <style>
        :host {display:block;width:60px;height:54px;pointer-events:none;font:14px PiqoWidget,Yekan,Tahoma,sans-serif}
        * {box-sizing:border-box}
        .widget{display:block;position:relative;width:100%;height:100%;padding:0;border-radius:27px 0 0 27px;isolation:isolate;-webkit-tap-highlight-color:transparent}
        .coin,.character,.halo,.spark,.cutout{position:absolute;pointer-events:none}
        .coin{inset:0;display:grid;place-items:center;border-radius:inherit;transform-origin:right center;overflow:hidden;background:radial-gradient(ellipse at 36% 15%,#8dffce 0%,#3dfaa3 32%,#22ef94 65%,#11ce7b 100%);box-shadow:inset 0 1.5px 2px #d9ffedcc,inset 0 -2px 3px #068d5d40,0 0 0 .6px #099b623d,0 3px 4px #005d3e1c,0 8px 17px -5px #0c694650;transition:scale .22s}
        .coin svg{width:22px;height:27px;fill:#0a1d16;filter:drop-shadow(0 1px .4px #b0ffdfaa)}
        .reflection{position:absolute;inset:-20%;background:linear-gradient(115deg,transparent 37%,#ffffff90 49%,transparent 60%);transform:translateX(-110%)}
        .cutout{width:112px;height:124px;bottom:24px;left:-40px;overflow:hidden;z-index:-1}
        .character{width:83px;left:14px;bottom:-9px;transform-origin:50% 80%;transform:translateY(115px) scale(.45);filter:drop-shadow(0px 3px 3px #11201d26)}
        .halo{border-radius:inherit;transform-origin:right center;inset:0;border:1.5px solid #22d990;border-right:0;opacity:0;z-index:-2}
        .spark{width:10px;height:13px;opacity:0;background:#17d688;clip-path:polygon(50% 0,62% 32%,73% 43%,100% 50%,73% 57%,62% 68%,50% 100%,38% 68%,27% 57%,0 50%,27% 43%,38% 32%)}
        .spark.a{top:-59px;left:-33px}
        .spark.b{top:-68px;left:-22px;width:6px;height:8px}
        .hint{
          position:absolute;right:calc(100% + 37px);top:-43px;
          width:max-content;padding:8px 14px;background:#fff;color:#11231c;
          font-size:14px;font-weight:700;line-height:22px;border-radius:14px;
          filter:drop-shadow(0 1px 2px #12281f1c) drop-shadow(0 5px 10px #12281f1a);
          transform-origin:right center;opacity:0;pointer-events:none
        }
        .hint::after{
          content:"";position:absolute;right:-4px;top:14px;width:10px;height:10px;
          transform:rotate(45deg);background:inherit;border-radius:2px
        }
        :host-context(.piqo-left) .widget {border-radius:0 27px 27px 0}
        :host-context(.piqo-left) :is(.coin,.halo) {transform-origin:left center}
        :host-context(.piqo-left) .halo {border-left:0;border-right:1.5px solid #22d990}
        :host-context(.piqo-left) .cutout {left:auto;right:-40px;scale:-1 1}
        :host-context(.piqo-left) .hint {right:auto;left:calc(100% + 37px);transform-origin:left center}
        :host-context(.piqo-left) .hint::after {right:auto;left:-4px}
        :host-context(.piqo-left) .spark.a {left:auto;right:-33px}
        :host-context(.piqo-left) .spark.b {left:auto;right:-22px}
        @media(prefers-reduced-motion:no-preference){
          :host-context(#piqo-main-btn:hover) .coin {scale:1.055}
          :host-context(#piqo-main-btn:active) .coin {scale:.94}
        }
      </style>
      <span class="widget" aria-hidden="true">
        <span class="hint" dir="rtl">قیمتشو مقایسه کن</span>
        <span class="halo"></span>
        <span class="cutout"><img class="character" alt=""></span>
        <span class="spark a"></span><span class="spark b"></span>
        <span class="coin">
          <svg viewBox="0 0 510 626" aria-hidden="true">
            <path d="M0 239h145v314a72.5 72.5 0 0 1-145 0z"/>
            <path fill-rule="evenodd" d="M0 239a255 239 0 1 0 510 0A255 239 0 1 0 0 239Zm150 0a105 105 0 1 1 210 0 105 105 0 1 1-210 0Z"/>
          </svg>
          <span class="reflection"></span>
        </span>
      </span>`;
    const element = selector => art.querySelector(selector);
    element('.character').src = image;
    if (!scene) document.body.appendChild(wrapper);

    function stop() {
      art.getAnimations().forEach(animation => animation.cancel());
    }
    wrapper.piqoStopMotion = stop;
    function play(speed = 1) {
      stop();
      const left = wrapper.classList.contains('piqo-left');
      function tween(selector,frames,duration,delay=0,easing='cubic-bezier(.28,.78,.24,1)'){
        element(selector).animate(frames,{duration:duration*speed, delay:delay*speed, easing,fill:'backwards'});
      }
      tween('.coin',[
        {transform:left ? 'translateX(-80px)' : 'translateX(80px)',easing:'cubic-bezier(.15,.75,.24,1)'},
        {transform:'scaleX(1.09)',offset:.52},
        {transform:'scaleX(.98)',offset:.82},
        {transform:'none'}
      ],510,0,'linear');
      tween('.halo',[{opacity:0,transform:'scale(.86)'},{opacity:.48,offset:.22},{transform:'scale(1.34)',opacity:0}],740,260);
      tween('.character',[
        {transform:'translate(6px,115px) rotate(12deg) scale(.56)',easing:'cubic-bezier(.2,.78,.2,1)'},
        {transform:'translate(-5px,-6px) rotate(-12deg) scale(1)',offset:.125,easing:'ease-in-out'},
        {transform:'translate(-3px,1px) rotate(-6deg) scale(1)',offset:.20,easing:'ease-in-out'},
        {transform:'translate(-2px,-2px) rotate(3deg) scale(1)',offset:.48,easing:'ease-in-out'},
        {transform:'translate(-4px,0px) rotate(-7deg) scale(1)',offset:.84,easing:'ease-in'},
        {transform:'translate(-4px,-3px) rotate(-8deg) scale(1)',offset:.89,easing:'cubic-bezier(.6,0,.82,.45)'},
        {transform:'translate(0,115px) rotate(6deg) scale(.45)'}
      ],3250,310,'linear');
      tween('.hint',[
        {opacity:0,transform:'translateX(8px) scale(.85)',easing:'cubic-bezier(.2,.75,.25,1)'},
        {opacity:1,transform:'none',offset:.10},
        {opacity:1,transform:'none',offset:.92,easing:'ease-in'},
        {opacity:0,transform:'translateX(5px) scale(.94)'}
      ],2450,700,'linear');
      for (const [selector,delay] of [['.spark.a',590],['.spark.b',735]]){
        tween(selector,[{opacity:0,transform:'scale(.15) rotate(-35deg)'},{opacity:1,transform:'scale(1.12) rotate(0deg)',offset:.38},{opacity:0,transform:'scale(.3) rotate(40deg)'}],710,delay,'ease-in-out');
      }
      tween('.reflection',[{transform:'translateX(-110%)'},{transform:'translateX(110%)'}],560,3250,'ease-in-out');
    }

    // Keep pointer capture on the pressed control, even across the page midpoint.
    let drag = null, moved = false;
    function bounds() {
      return scene?.getBoundingClientRect() ?? {left:0, top:0, width:innerWidth, height:innerHeight};
    }
    function place(x, y, snap) {
      const area = bounds();
      const rect = wrapper.getBoundingClientRect();
      const left = x < area.width / 2;
      const centerY = Math.max(rect.height / 2, Math.min(area.height - rect.height / 2, y));
      const centerX = Math.max(rect.width / 2, Math.min(area.width - rect.width / 2, x));
      // Preserve the preview's zoom transform and the vertical position on resize.
      const shift = rect.top + rect.height / 2 - area.top - wrapper.offsetTop;
      wrapper.style.top = ((centerY - shift) / area.height * 100) + '%';
      if (snap) {
        wrapper.classList.toggle('piqo-left', left);
        wrapper.style.left = left ? '0px' : 'auto';
        wrapper.style.right = left ? 'auto' : '0px';
      } else {
        wrapper.style.right = 'auto';
        const offset = wrapper.classList.contains('piqo-left') ? 0 : rect.width - wrapper.offsetWidth;
        wrapper.style.left = (centerX - rect.width / 2 + offset) + 'px';
      }
    }

    function start(event) {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      moved = false;
      const rect = wrapper.getBoundingClientRect();
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY,
        cx:rect.left + rect.width / 2, cy:rect.top + rect.height / 2};
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    button.addEventListener('pointerdown', start);
    grip.addEventListener('pointerdown', start);
    wrapper.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!moved && Math.hypot(dx,dy) < 4) return;
      if (!moved) {
        stop();
        wrapper.classList.add('piqo-dragging');
        moved = true;
      }
      const area = bounds();
      place(drag.cx + dx - area.left, drag.cy + dy - area.top, false);
    });
    wrapper.addEventListener('lostpointercapture', event => {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      if (!moved) return;
      wrapper.classList.remove('piqo-dragging');
      const rect = wrapper.getBoundingClientRect(), area = bounds();
      place(rect.left + rect.width / 2 - area.left, rect.top + rect.height / 2 - area.top, true);
      const dx = rect.left - wrapper.getBoundingClientRect().left;
      if (dx && !reduced.matches) wrapper.animate({translate:[dx + 'px','0px']},{duration:260,easing:'ease-out'});
    });
    grip.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      stop();
      const rect = wrapper.getBoundingClientRect(), area = bounds();
      const x = event.key === 'ArrowLeft' ? 0 : event.key === 'ArrowRight' ? area.width : rect.left - area.left;
      const dy = event.key === 'ArrowUp' ? -24 : event.key === 'ArrowDown' ? 24 : 0;
      place(x,rect.top + rect.height / 2 - area.top + dy,true);
    });
    wrapper.querySelector('#piqo-close').addEventListener('click', event => {
      event.stopPropagation();
      stop();
      if (scene) wrapper.style.display = 'none';
      else {
        dismissed = true;
        wrapper.remove();
      }
    });
    button.addEventListener('click', event => {
      if (!moved || event.detail === 0) openWidget();
    });
    if (scene) return play;
    if (!played && !reduced.matches) {
      played = true;
      play();
    }
  }

  return {navigate, mount};
})();
