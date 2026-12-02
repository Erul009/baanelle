/* BAANELLE — ตัวช่วยเรนเดอร์หน้าเว็บ (ไม่ต้องใช้ build tool) */
(function () {
  'use strict';

  var DATA = window.BAANELLE;
  var B = DATA.brand;

  // โลโก้ที่ตั้งไว้ในหลังบ้าน (ว่าง = ใช้มาร์ก SVG เดิม)
  var SITE = { logo: '', icon: '' };

  // ข้อความที่แก้ได้จากหลังบ้าน
  var TEXTDEF = (window.BAANELLE_TEXT && window.BAANELLE_TEXT.defaults) || {};
  // ข้อความที่แก้ไว้แล้ว (จาก api/pages หรือ text.js ที่ build ต่อท้ายบน Pages)
  var TXT = (window.BAANELLE_TEXT && window.BAANELLE_TEXT.overrides) || {};

  /* ---------- ไอคอน ---------- */
  var ICON = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    wood: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 0 1 9 9 9 9 0 0 1-9 9 9 9 0 0 1-9-9 9 9 0 0 1 9-9Z"/><path d="M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5Z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  };

  /* ---------- ตัวช่วย ---------- */
  function el(id) {
    return document.getElementById(id);
  }

  function money(n) {
    return '฿' + n.toLocaleString('th-TH');
  }

  function categoryLabel(key) {
    var c = DATA.categories.filter(function (x) {
      return x.key === key;
    })[0];
    return c ? c.label : '';
  }

  function query(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function logoMark(size) {
    if (SITE.logo) {
      return (
        '<img class="logo__mark" src="' +
        SITE.logo +
        '" alt="" aria-hidden="true" style="' +
        (size ? 'width:' + size + 'px;' : '') +
        'height:auto" />'
      );
    }
    return (
      '<svg class="logo__mark" viewBox="0 0 40 48" fill="none" aria-hidden="true" style="' +
      (size ? 'width:' + size + 'px;height:auto' : '') +
      '">' +
      '<g stroke="#8b5a2b" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M11 4h10.5a9.5 9.5 0 0 1 0 19H11"/>' +
      '<path d="M11 23h12.5a10.5 10.5 0 0 1 0 21H11"/>' +
      '<path d="M11 4c-5.5 6-6.5 12 .5 19-6 8-4.5 16-.5 21" opacity="0.75"/>' +
      '</g>' +
      '<path fill="#c79a4c" d="M24.6 32.2c2.4 1.4 3.6 3 3.6 4.8 0 2.3-2 4-4.4 4-2.5 0-4.3-1.6-4.3-3.7 0-1.9 1.4-3.2 3.2-4.3-.4 1.6.3 2.4 1.1 2.6-.4-1.3-.3-2.4.8-3.4z"/>' +
      '</svg>'
    );
  }

  function logo(href, extraClass) {
    if (SITE.logo) {
      return (
        '<a class="logo logo--image ' +
        (extraClass || '') +
        '" href="' +
        href +
        '" aria-label="BAANELLE Furniture Design — หน้าแรก">' +
        '<img class="logo__img" src="' +
        SITE.logo +
        '" alt="BAANELLE Furniture Design" /></a>'
      );
    }
    return (
      '<a class="logo ' +
      (extraClass || '') +
      '" href="' +
      href +
      '" aria-label="BAANELLE Furniture Design — หน้าแรก">' +
      logoMark() +
      '<span class="logo__type"><span class="logo__name">' +
      B.name +
      '</span><span class="logo__sub">' +
      B.sub +
      '</span></span></a>'
    );
  }

  /* ---------- โลโก้จากหลังบ้าน ---------- */
  function applyFavicon() {
    if (!SITE.icon) return;
    var links = document.querySelectorAll('link[rel="icon"]');
    if (!links.length) {
      var link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
      links = [link];
    }
    for (var i = 0; i < links.length; i++) {
      links[i].setAttribute('href', SITE.icon);
      links[i].removeAttribute('type');
    }
  }

  /* บน GitHub Pages ไม่มี backend — ข้ามการเรียก API ไปเลย จะได้ไม่มี 404 ใน console */
  function hasApi() {
    return !/\.github\.io$/i.test(location.hostname);
  }

  function loadSite() {
    // บน Pages อ่านโลโก้/ไอคอนจากไฟล์ data/site.json ที่ build คัดลอกมาด้วย
    var url = hasApi() ? 'api/site' : 'data/site.json';
    return fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        if (!data) return;
        SITE.logo = data.logo || '';
        SITE.icon = data.icon || '';
      })
      .catch(function () {
        /* ไม่มีเซิร์ฟเวอร์/ไฟล์ = ใช้โลโก้ SVG เดิม */
      });
  }

  /* ---------- ข้อความจากหลังบ้าน ---------- */
  function txt(key, fallback) {
    var v = TXT[key];
    if (typeof v === 'string' && v !== '') return v;
    if (typeof TEXTDEF[key] === 'string') return TEXTDEF[key];
    return fallback || '';
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function multiline(s) {
    return escapeHtml(s).replace(/\n/g, '<br />');
  }

  function loadPages() {
    if (!hasApi()) return Promise.resolve();
    return fetch('api/pages', { headers: { Accept: 'application/json' } })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        if (!data || !data.t) return;
        TXT = data.t;
        applyBrand();
      })
      .catch(function () {
        /* ไม่มีเซิร์ฟเวอร์ = ใช้ข้อความในไฟล์ HTML */
      });
  }

  function applyBrand() {
    var map = {
      'brand.phone': 'phone',
      'brand.email': 'email',
      'brand.line': 'line',
      'brand.hours': 'hours',
      'brand.address': 'address',
      'brand.mapUrl': 'mapUrl',
    };
    Object.keys(map).forEach(function (k) {
      var v = TXT[k];
      if (typeof v === 'string' && v !== '') B[map[k]] = v;
    });
    if (typeof TXT['brand.phone'] === 'string' && TXT['brand.phone'] !== '') {
      B.phoneHref = TXT['brand.phone'].replace(/[^0-9+]/g, '');
    }
  }

  function applyText() {
    var nodes = document.querySelectorAll('[data-t]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-t');
      var v = TXT[key];
      if (typeof v === 'string' && v !== '') nodes[i].innerHTML = multiline(v);
    }
  }

  /* เติมเฉพาะช่องที่ถูกแก้ในหลังบ้าน — ถ้าไม่ได้แก้ ปล่อยข้อความใน HTML ไว้ตามเดิม */
  function fillContactCard() {
    if (TXT['brand.address']) {
      var addr = el('contact-address');
      if (addr) addr.innerHTML = multiline(B.address);
    }
    if (TXT['brand.hours']) {
      var hours = el('contact-hours');
      if (hours) hours.innerHTML = multiline(B.hours);
    }
    if (TXT['brand.phone']) {
      var phone = el('contact-phone');
      if (phone) {
        phone.textContent = B.phone;
        phone.setAttribute('href', 'tel:' + B.phoneHref);
      }
    }
    if (TXT['brand.line']) {
      var line = el('contact-line');
      if (line) line.textContent = B.line;
    }
    if (TXT['brand.email']) {
      var mail = el('contact-email');
      if (mail) {
        mail.textContent = B.email;
        mail.setAttribute('href', 'mailto:' + B.email);
      }
    }
    if (TXT['brand.mapUrl']) {
      var map = el('contact-map-link');
      if (map) map.setAttribute('href', B.mapUrl);
    }
  }

  var NAV = [
    { href: 'works.html', label: 'ผลงานทั้งหมด' },
    { href: 'index.html#studio', label: 'เกี่ยวกับสตูดิโอ' },
    { href: 'index.html#process', label: 'ขั้นตอนการทำงาน' },
    { href: 'contact.html', label: 'ติดต่อเรา' },
  ];

  function navItems(prefix) {
    var page = document.body.dataset.page;
    return NAV.map(function (item) {
      var active =
        (item.href === 'works.html' && page === 'works') ||
        (item.href === 'contact.html' && page === 'contact');
      return (
        '<a href="' +
        item.href +
        '"' +
        (active ? ' aria-current="page"' : '') +
        '>' +
        item.label +
        '</a>'
      );
    }).join('');
  }

  /* ---------- header / footer ---------- */
  function renderHeader() {
    var host = el('site-header');
    if (!host) return;
    host.innerHTML =
      '<div class="announce">ผลิตในกรุงเทพฯ <span>·</span> นัดชมโชว์รูมได้ทุกวันพฤหัสบดี – อาทิตย์ <span>·</span> รับออกแบบตามสั่ง</div>' +
      '<header class="header" id="top-bar"><div class="wrap header__inner">' +
      '<div class="header__start"><button class="menu-toggle" type="button" aria-label="เปิดเมนู" aria-expanded="false" id="menu-open">' +
      ICON.menu +
      '</button><nav class="nav" aria-label="เมนูหลัก">' +
      navItems() +
      '</nav></div>' +
      logo('index.html') +
      '<div class="header__end"><a class="btn btn--sm" href="contact.html">นัดชมโชว์รูม</a></div>' +
      '</div></header>' +
      '<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="เมนู">' +
      '<div class="drawer__scrim" data-close></div>' +
      '<div class="drawer__panel"><div class="drawer__top">' +
      logo('index.html') +
      '<button class="menu-toggle" type="button" aria-label="ปิดเมนู" data-close>' +
      ICON.close +
      '</button></div>' +
      '<nav class="drawer__links">' +
      navItems() +
      '</nav>' +
      '<div class="drawer__foot"><a href="tel:' +
      B.phoneHref +
      '">โทร ' +
      B.phone +
      '</a><a href="mailto:' +
      B.email +
      '">' +
      B.email +
      '</a><span>' +
      B.hours +
      '</span></div></div></div>';

    var bar = el('top-bar');
    var onScroll = function () {
      bar.classList.toggle('is-stuck', window.scrollY > 6);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    var drawer = el('drawer');
    var openBtn = el('menu-open');
    function setDrawer(open) {
      drawer.classList.toggle('is-open', open);
      openBtn.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    }
    openBtn.addEventListener('click', function () {
      setDrawer(true);
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) setDrawer(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setDrawer(false);
    });
  }

  function renderFooter() {
    var host = el('site-footer');
    if (!host) return;
    var cols = [
      {
        title: 'ผลงาน',
        links: DATA.categories
          .slice(0, 4)
          .map(function (c) {
            return [c.label, 'works.html?category=' + c.key];
          })
          .concat([['ทั้งหมด', 'works.html']]),
      },
      {
        title: 'บริการ',
        links: [
          ['ออกแบบตามสั่ง', 'contact.html'],
          ['นัดชมโชว์รูม', 'contact.html'],
          ['งานโครงการ', 'contact.html'],
          ['รับประกัน 5 ปี', 'index.html#process'],
        ],
      },
      {
        title: 'ติดต่อ',
        links: [
          ['โทร ' + B.phone, 'tel:' + B.phoneHref],
          ['LINE ' + B.line, 'contact.html'],
          [B.email, 'mailto:' + B.email],
          ['โชว์รูมทองหล่อ', 'contact.html'],
        ],
      },
    ];
    host.innerHTML =
      '<footer class="footer"><div class="wrap">' +
      '<div class="footer__top"><div class="footer__news">' +
      '<h2>' +
      escapeHtml(txt('footer.newsTitle')) +
      '</h2>' +
      '<p>' +
      escapeHtml(txt('footer.newsBody')) +
      '</p>' +
      '<form class="news-form" id="news-form">' +
      '<input type="email" name="email" required placeholder="อีเมลของคุณ" aria-label="อีเมลสำหรับรับข่าวสาร" />' +
      '<button type="submit" aria-label="สมัครรับข่าวสาร">' +
      ICON.arrow +
      '</button></form>' +
      '<p class="news-note" id="news-note">' +
      escapeHtml(txt('footer.newsNote')) +
      '</p>' +
      '</div><div class="footer__cols">' +
      cols
        .map(function (col) {
          return (
            '<div><h3>' +
            col.title +
            '</h3><ul>' +
            col.links
              .map(function (l) {
                return '<li><a href="' + l[1] + '">' + l[0] + '</a></li>';
              })
              .join('') +
            '</ul></div>'
          );
        })
        .join('') +
      '</div></div>' +
      '<div class="footer__bottom">' +
      '<p>© ' +
      new Date().getFullYear() +
      ' ' +
      B.name +
      ' Furniture Design' +
      '</p>' +
      logo('index.html', 'logo--footer') +
      '<a class="footer__admin" href="admin.html">จัดการเว็บไซต์</a>' +
      '</div></div></footer>';

    var form = el('news-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = form.email.value.trim();
        var note = el('news-note');
        var btn = form.querySelector('button');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
          note.textContent = 'อีเมลยังไม่ถูกต้อง ลองพิมพ์ใหม่อีกครั้ง';
          note.classList.add('is-error');
          return;
        }
        if (btn) btn.disabled = true;
        note.classList.remove('is-error');
        note.textContent = 'กำลังสมัคร…';
        fetch('api/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, page: document.body.dataset.page || '' }),
        })
          .then(function (res) {
            return res
              .json()
              .catch(function () {
                return {};
              })
              .then(function (data) {
                if (!res.ok) throw new Error(data.error || 'สมัครไม่สำเร็จ');
                return data;
              });
          })
          .then(function (data) {
            note.textContent = data.already
              ? 'อีเมลนี้อยู่ในรายชื่อแล้ว ขอบคุณค่ะ'
              : 'ขอบคุณค่ะ เราจะส่งข่าวสารถึง ' + email;
            form.reset();
          })
          .catch(function (err) {
            note.textContent = err.message + ' — ลองอีกครั้ง หรืออีเมลมาที่ ' + B.email;
            note.classList.add('is-error');
          })
          .then(function () {
            if (btn) btn.disabled = false;
          });
      });
    }
  }

  /* ---------- การ์ดผลงาน ---------- */
  function card(w, delay) {
    var tag = '';
    if (w.badge) {
      tag =
        '<span class="card__tag ' +
        (w.badge === 'ใหม่' ? 'card__tag--new' : '') +
        '">' +
        w.badge +
        '</span>';
    }
    var media = w.image
      ? '<img src="' + w.image + '" alt="' + w.name + '" loading="lazy" />'
      : '<span class="card__noimg" aria-hidden="true"></span>';
    return (
      '<a class="card reveal" href="work.html?slug=' +
      w.slug +
      '" style="transition-delay:' +
      (delay || 0) +
      'ms">' +
      '<div class="card__media">' +
      media +
      tag +
      '</div>' +
      '<div class="card__body"><div><h3 class="card__name">' +
      w.name +
      '</h3><p class="card__short">' +
      w.short +
      '</p></div>' +
      '<p class="card__price">เริ่มต้น ' +
      money(w.price) +
      '</p></div></a>'
    );
  }

  /* รูปสินค้าที่ยาวเกิน 4:5 ให้ครอปเฉพาะขอบบนที่ว่าง (ยึดล่าง) เพื่อไม่ให้การ์ดสูงเกิน */
  function fitCards() {
    var imgs = document.querySelectorAll('.grid-works--gallery .card__media img');
    Array.prototype.forEach.call(imgs, function (img) {
      function apply() {
        if (!img.naturalWidth || !img.naturalHeight) return;
        var media = img.parentNode;
        if (img.naturalHeight / img.naturalWidth > 1.25) {
          media.style.aspectRatio = '4 / 5';
          img.style.height = '100%';
          img.style.objectFit = 'cover';
          img.style.objectPosition = 'center bottom';
        } else {
          media.style.aspectRatio = '';
          img.style.height = '';
          img.style.objectFit = '';
          img.style.objectPosition = '';
        }
      }
      if (img.complete) apply();
      else img.addEventListener('load', apply);
    });
  }

  function observeReveal() {
    fitCards();
    var items = document.querySelectorAll('.reveal:not(.is-in)');
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (n) {
        n.classList.add('is-in');
      });
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.05 }
    );
    items.forEach(function (n) {
      io.observe(n);
    });
  }

  /* ---------- หน้าแรก ---------- */
  function renderHome() {
    var grid = el('featured-grid');
    if (grid) {
      var featured = DATA.works.filter(function (w) {
        return w.featured;
      });
      grid.innerHTML = featured
        .slice(0, 6)
        .map(function (w, i) {
          return card(w, (i % 3) * 70);
        })
        .join('');
    }

    var cats = el('category-list');
    if (cats) {
      cats.innerHTML = DATA.categories
        .slice(0, 3)
        .map(function (c) {
          return (
            '<a class="cat reveal" href="works.html?category=' +
            c.key +
            '">' +
            (c.image ? '<img src="' + c.image + '" alt="' + c.label + '" loading="lazy" />' : '') +
            '<div class="cat__text"><h3>' +
            c.label +
            '</h3><p>' +
            c.blurb +
            '</p></div></a>'
          );
        })
        .join('');
    }

    var steps = el('step-list');
    if (steps) {
      steps.innerHTML = DATA.process
        .map(function (s) {
          return (
            '<article class="step reveal"><p class="step__num">' +
            s.step +
            '</p><h3>' +
            s.title +
            '</h3><p>' +
            s.body +
            '</p></article>'
          );
        })
        .join('');
    }

    var promises = el('promise-list');
    if (promises) {
      var icons = [ICON.wood, ICON.shield, ICON.pin];
      promises.innerHTML = DATA.promises
        .map(function (p, i) {
          return (
            '<li class="promise reveal">' +
            icons[i] +
            '<div><h3>' +
            p.title +
            '</h3><p>' +
            p.body +
            '</p></div></li>'
          );
        })
        .join('');
    }

    var quotes = el('quote-list');
    if (quotes) {
      quotes.innerHTML = DATA.testimonials
        .map(function (q) {
          return (
            '<figure class="quote reveal"><p>“' +
            q.quote +
            '”</p><footer>' +
            q.name +
            ' · ' +
            q.place +
            '</footer></figure>'
          );
        })
        .join('');
    }

    var heroLink = el('hero-featured');
    if (heroLink) {
      var pick = DATA.works.filter(function (w) {
        return w.featured && w.image;
      })[1];
      if (pick) {
        heroLink.href = 'work.html?slug=' + pick.slug;
        heroLink.innerHTML =
          '<img src="' +
          pick.image +
          '" alt="" />' +
          '<span class="hero__badge-text"><b>' +
          pick.name +
          '</b><small>' +
          pick.short +
          ' · เริ่มต้น ' +
          money(pick.price) +
          '</small></span>' +
          '<span class="hero__badge-arrow">' +
          ICON.arrow +
          '</span>';
      }
    }
  }

  /* ---------- หน้าผลงานทั้งหมด ---------- */
  function renderWorks() {
    var grid = el('works-grid');
    if (!grid) return;

    var state = { category: query('category') || '', sort: query('sort') || 'new' };
    var chips = el('filter-chips');
    var sort = el('sort-select');
    var count = el('result-count');

    var options = [{ key: '', label: 'ทั้งหมด' }].concat(
      DATA.categories.map(function (c) {
        return { key: c.key, label: c.label };
      })
    );
    chips.innerHTML = options
      .map(function (o) {
        return (
          '<button class="chip" type="button" data-cat="' +
          o.key +
          '" aria-pressed="' +
          (state.category === o.key) +
          '">' +
          o.label +
          '</button>'
        );
      })
      .join('');

    function list() {
      var items = DATA.works.filter(function (w) {
        return !state.category || w.category === state.category;
      });
      items.sort(function (a, b) {
        if (state.sort === 'price-asc') return a.price - b.price;
        if (state.sort === 'price-desc') return b.price - a.price;
        return (b.year || 0) - (a.year || 0);
      });
      return items;
    }

    function paint() {
      var items = list();
      grid.innerHTML = items.length
        ? items
            .map(function (w, i) {
              return card(w, (i % 3) * 60);
            })
            .join('')
        : '<div class="empty" style="grid-column:1/-1"><h3>ยังไม่มีผลงานในหมวดนี้</h3><p>ลองเลือกหมวดอื่น หรือให้เราออกแบบให้คุณโดยเฉพาะ</p><a class="btn btn--ghost btn--sm" href="contact.html" style="margin-top:18px">คุยกับสตูดิโอ</a></div>';
      count.textContent = 'แสดง ' + items.length + ' จาก ' + DATA.works.length + ' ผลงาน';
      chips.querySelectorAll('.chip').forEach(function (c) {
        c.setAttribute('aria-pressed', String(c.dataset.cat === state.category));
      });
      observeReveal();
      var url = new URL(window.location.href);
      state.category ? url.searchParams.set('category', state.category) : url.searchParams.delete('category');
      window.history.replaceState({}, '', url);
    }

    chips.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      state.category = chip.dataset.cat;
      paint();
    });

    sort.value = state.sort;
    sort.addEventListener('change', function () {
      state.sort = sort.value;
      paint();
    });

    paint();
  }

  /* ---------- หน้ารายละเอียดผลงาน ---------- */
  function renderPiece() {
    var root = el('piece-root');
    if (!root) return;

    var slug = query('slug');
    var work = DATA.works.filter(function (w) {
      return w.slug === slug;
    })[0];

    if (!work) {
      root.innerHTML =
        '<div class="page-head"><div class="crumbs"><a href="index.html">หน้าแรก</a>' +
        ICON.chevron +
        '<a href="works.html">ผลงาน</a></div><h1>ไม่พบผลงานชิ้นนี้</h1><p class="lede">ผลงานอาจถูกย้ายหรือเปลี่ยนชื่อ ลองดูผลงานทั้งหมดของเราได้เลย</p><a class="btn" href="works.html" style="margin-top:24px">ดูผลงานทั้งหมด</a></div>';
      return;
    }

    document.title = work.name + ' — BAANELLE Furniture Design';
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', work.name + ' ' + work.short + ' โดย BAANELLE Furniture Design');

    var photos = (work.images && work.images.length ? work.images : [work.image]).filter(Boolean);
    var views =
      photos.length > 1
        ? photos.map(function (src, i) {
            return { label: 'ภาพที่ ' + (i + 1), src: src, style: '' };
          })
        : [
            { label: 'ภาพรวม', src: photos[0] || work.image, style: '' },
            { label: 'รายละเอียด', src: photos[0] || work.image, style: 'transform:scale(1.9);transform-origin:50% 40%' },
            { label: 'พื้นผิว', src: photos[0] || work.image, style: 'transform:scale(2.5);transform-origin:55% 70%' },
          ];
    var related = DATA.works
      .filter(function (w) {
        return w.slug !== work.slug && w.category === work.category;
      })
      .concat(
        DATA.works.filter(function (w) {
          return w.slug !== work.slug && w.category !== work.category && w.featured;
        })
      )
      .slice(0, 3);

    var options = work.options
      ? '<div class="option"><p class="option__label">' +
        work.options.name +
        ' <span id="option-value">' +
        work.options.values[0] +
        '</span></p><div class="option__values" id="option-values">' +
        work.options.values
          .map(function (v, i) {
            return (
              '<button type="button" aria-pressed="' +
              (i === 0) +
              '" data-value="' +
              v +
              '">' +
              v +
              '</button>'
            );
          })
          .join('') +
        '</div></div>'
      : '';

    root.innerHTML =
      '<div class="crumbs"><a href="index.html">หน้าแรก</a>' +
      ICON.chevron +
      '<a href="works.html">ผลงาน</a>' +
      ICON.chevron +
      '<a href="works.html?category=' +
      work.category +
      '">' +
      categoryLabel(work.category) +
      '</a></div>' +
      '<div class="piece"><div class="gallery">' +
      '<div class="gallery__main"><img id="gallery-img" src="' +
      (photos[0] || work.image) +
      '" alt="' +
      work.name +
      '" /></div>' +
      '<div class="gallery__thumbs" id="gallery-thumbs">' +
      views
        .map(function (v, i) {
          return (
            '<button class="thumb" type="button" aria-pressed="' +
            (i === 0) +
            '" aria-label="' +
            v.label +
            '" data-index="' +
            i +
            '"><img src="' +
            (v.src || work.image) +
            '" alt="" style="' +
            v.style +
            '" /></button>'
          );
        })
        .join('') +
      '</div></div>' +
      '<div class="piece__body"><p class="piece__cat">' +
      categoryLabel(work.category) +
      '</p><h1>' +
      work.name +
      '</h1>' +
      '<p class="piece__price">เริ่มต้น <strong>' +
      money(work.price) +
      '</strong> <small>· ระยะผลิต ' +
      work.lead +
      '</small></p>' +
      '<p class="piece__desc">' +
      work.description +
      '</p>' +
      options +
      '<div class="piece__actions"><a class="btn" href="contact.html?piece=' +
      work.slug +
      '">สอบถามชิ้นนี้' +
      ICON.arrow +
      '</a><a class="btn btn--ghost" href="tel:' +
      B.phoneHref +
      '">โทร ' +
      B.phone +
      '</a></div>' +
      '<p class="piece__note">ทุกชิ้นผลิตตามสั่ง ปรับขนาดและวัสดุได้ตามพื้นที่จริงของคุณ</p>' +
      '<dl class="specs"><dt>ขนาด</dt><dd>' +
      work.dims +
      '</dd><dt>วัสดุ</dt><dd>' +
      work.materials +
      '</dd><dt>ระยะผลิต</dt><dd>' +
      work.lead +
      '</dd></dl>' +
      '<div class="accordion" id="accordion">' +
      acc('รายละเอียดงาน', '<ul>' + work.details.map(function (d) {
        return '<li>' + d + '</li>';
      }).join('') + '</ul>', true) +
      acc('การดูแลรักษา', '<p>ใช้ผ้าหมาดเช็ดทำความสะอาด หลีกเลี่ยงน้ำยาที่มีส่วนผสมของแอลกอฮอล์หรือสารกัดกร่อน สำหรับงานไม้จริงควรหลีกเลี่ยงแสงแดดจัดต่อเนื่อง และทาด้วยน้ำมันบำรุงปีละครั้ง — เรามีชุดดูแลให้พร้อมคู่มือเมื่อส่งมอบ</p>', false) +
      acc('จัดส่งและติดตั้ง', '<p>จัดส่งและติดตั้งโดยทีมงาน BAANELLE ในเขตกรุงเทพฯ และปริมณฑล ไม่มีค่าใช้จ่ายเพิ่ม · ต่างจังหวัดคิดตามระยะทางจริง เราจะยืนยันวันติดตั้งให้อีกครั้งเมื่องานผลิตเสร็จ</p>', false) +
      '</div></div></div>' +
      '<section class="section"><div class="section-head"><div><p class="eyebrow">ผลงานอื่น ๆ</p><h2>ชิ้นที่เข้ากันได้</h2></div><a class="text-link" href="works.html">ดูทั้งหมด' +
      ICON.arrow +
      '</a></div><div class="grid-works">' +
      related
        .map(function (w, i) {
          return card(w, i * 60);
        })
        .join('') +
      '</div></section>';

    var thumbs = el('gallery-thumbs');
    thumbs.addEventListener('click', function (e) {
      var btn = e.target.closest('.thumb');
      if (!btn) return;
      var view = views[Number(btn.dataset.index)];
      var img = el('gallery-img');
      img.style.transform = view.style ? view.style.split(';')[0].replace('transform:', '') : '';
      img.style.transformOrigin = view.style ? view.style.split(';')[1].replace('transform-origin:', '') : '';
      if (view.src && img.getAttribute('src') !== view.src) img.setAttribute('src', view.src);
      thumbs.querySelectorAll('.thumb').forEach(function (t) {
        t.setAttribute('aria-pressed', String(t === btn));
      });
    });

    if (work.options) {
      var values = el('option-values');
      values.addEventListener('click', function (e) {
        var btn = e.target.closest('button');
        if (!btn) return;
        el('option-value').textContent = btn.dataset.value;
        values.querySelectorAll('button').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
      });
    }

    el('accordion').addEventListener('click', function (e) {
      var trigger = e.target.closest('.acc__trigger');
      if (!trigger) return;
      var item = trigger.parentElement;
      var open = item.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', String(open));
    });

    observeReveal();
  }

  function acc(title, body, open) {
    return (
      '<div class="acc' +
      (open ? ' is-open' : '') +
      '"><button class="acc__trigger" type="button" aria-expanded="' +
      !!open +
      '">' +
      title +
      ICON.plus +
      '</button><div class="acc__panel">' +
      body +
      '</div></div>'
    );
  }

  /* ---------- หน้าติดต่อ ---------- */
  function renderContact() {
    var form = el('contact-form');
    if (!form) return;

    var pieceSlug = query('piece');
    var piece = DATA.works.filter(function (w) {
      return w.slug === pieceSlug;
    })[0];

    var select = form.querySelector('select[name="piece"]');
    select.innerHTML =
      '<option value="">ยังไม่แน่ใจ / ปรึกษาก่อน</option>' +
      DATA.works
        .map(function (w) {
          return '<option value="' + w.slug + '">' + w.name + ' — ' + categoryLabel(w.category) + '</option>';
        })
        .join('') +
      '<option value="custom">งานออกแบบตามสั่ง</option>';

    if (piece) {
      select.value = piece.slug;
      var message = form.querySelector('textarea[name="message"]');
      message.value = 'สนใจ' + piece.name + ' (' + piece.short + ') ต้องการทราบราคาและระยะเวลาผลิตค่ะ/ครับ';
    }

    var status = el('form-status');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name.value.trim();
      var contact = form.elements.contact.value.trim();
      var message = form.elements.message.value.trim();
      var pieceLabel = select.value
        ? select.options[select.selectedIndex].textContent
        : 'ปรึกษาเรื่องออกแบบ';

      var btn = form.querySelector('button[type="submit"]');
      status.classList.remove('is-error');
      status.classList.add('is-visible');

      if (!name || !contact) {
        status.textContent = 'กรุณากรอกชื่อและช่องทางติดต่อก่อนส่ง';
        status.classList.add('is-error');
        return;
      }

      btn.disabled = true;
      status.textContent = 'กำลังส่งข้อความ…';

      fetch('api/contact', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name,
          contact: contact,
          piece: pieceLabel,
          message: message,
          page: window.location.pathname
        })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (!res.ok) throw new Error(data.error || 'ส่งข้อความไม่สำเร็จ');
              return data;
            });
        })
        .then(function () {
          status.innerHTML =
            'ได้รับข้อความแล้ว ขอบคุณ ' +
            name +
            ' ค่ะ/ครับ — ทีมสตูดิโอจะติดต่อกลับที่ ' +
            contact +
            ' ภายใน 1 วันทำการ หรือทักไลน์ ' +
            B.line +
            ' ได้เช่นกัน';
          form.reset();
          select.value = '';
        })
        .catch(function (err) {
          var subject = 'สอบถาม: ' + pieceLabel;
          var body =
            'ชื่อ: ' + name + '\n' +
            'ช่องทางติดต่อ: ' + contact + '\n' +
            'สนใจ: ' + pieceLabel + '\n\n' +
            message;
          status.innerHTML =
            'ส่งผ่านเซิร์ฟเวอร์ไม่สำเร็จ (' +
            err.message +
            ') — <a class="form__mailto" href="mailto:' +
            B.email +
            '?subject=' +
            encodeURIComponent(subject) +
            '&body=' +
            encodeURIComponent(body) +
            '">กดที่นี่เพื่อส่งทางอีเมลแทน</a> หรือทักไลน์ ' +
            B.line;
          status.classList.add('is-error');
        })
        .then(function () {
          btn.disabled = false;
        });
    });
  }

  /* ---------- เริ่มทำงาน ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    loadSite()
      .then(loadPages)
      .then(function () {
        applyFavicon();
        applyText();
        renderHeader();
        renderFooter();
        renderHome();
        renderWorks();
        renderPiece();
        renderContact();
        fillContactCard();
        observeReveal();
      });
  });
})();
