/* BAANELLE — ระบบหลังบ้าน (ทำงานคู่กับ server.ps1) */
(function () {
  'use strict';

  /* ---------------- helpers ---------------- */
  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function money(n) {
    return '฿' + Number(n || 0).toLocaleString('th-TH');
  }

  var toastTimer = 0;
  function toast(message, isError) {
    var box = $('#toast');
    box.textContent = message;
    box.classList.toggle('is-error', !!isError);
    box.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.classList.remove('is-visible');
    }, isError ? 5200 : 3200);
  }

  /* ---------------- api ---------------- */
  function request(method, url, body) {
    var opts = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          if (!res.ok) {
            var err = new Error(data.error || 'เกิดข้อผิดพลาด (' + res.status + ')');
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
    });
  }

  var api = {
    session: function () {
      return request('GET', 'api/session');
    },
    login: function (password) {
      return request('POST', 'api/login', { password: password });
    },
    logout: function () {
      return request('POST', 'api/logout', {});
    },
    content: function () {
      return request('GET', 'api/content');
    },
    save: function (payload) {
      return request('PUT', 'api/content', payload);
    },
    describe: function (payload) {
      return request('POST', 'api/ai/describe', payload);
    },
    upload: function (name, data) {
      return request('POST', 'api/upload', { name: name, data: data });
    },
    password: function (current, next) {
      return request('POST', 'api/password', { current: current, next: next });
    },
    messages: function () {
      return request('GET', 'api/messages');
    },
    markMessage: function (id, read) {
      return request('POST', 'api/messages/read', { id: id, read: !!read });
    },
    markAllMessages: function (read) {
      return request('POST', 'api/messages/read', { all: true, read: !!read });
    },
    removeMessage: function (id) {
      return request('DELETE', 'api/messages?id=' + encodeURIComponent(id));
    },
    site: function () {
      return request('GET', 'api/site');
    },
    saveLogo: function (slot, name, data) {
      return request('POST', 'api/logo', { slot: slot, name: name, data: data });
    },
    clearLogo: function (slot) {
      return request('DELETE', 'api/logo?slot=' + encodeURIComponent(slot));
    },
    pages: function () {
      return request('GET', 'api/pages');
    },
    savePages: function (payload) {
      return request('PUT', 'api/pages', payload);
    },
    subscribers: function () {
      return request('GET', 'api/subscribers');
    },
    removeSubscriber: function (id) {
      return request('DELETE', 'api/subscribers?id=' + encodeURIComponent(id));
    }
  };

  /* ---------------- state ---------------- */
  var state = {
    content: null,
    categories: [],
    works: [],
    draft: null,
    originalSlug: null,
    isNew: false,
    dirty: false,
    q: '',
    messages: [],
    unread: 0,
    site: { logo: '', icon: '' },
    pages: { rev: 0, t: {} },
    subs: [],
    view: 'edit'
  };

  /* ---------------- boot / auth ---------------- */
  function showLogin() {
    $('#boot').hidden = true;
    $('#dash-view').hidden = true;
    $('#login-view').hidden = false;
    var pw = $('#login-password');
    if (pw) pw.focus();
  }

  function showDash() {
    $('#boot').hidden = true;
    $('#login-view').hidden = true;
    $('#dash-view').hidden = false;
    renderList();
    renderMain();
    loadMessages();
    loadSite();
    loadPages();
    loadSubs();
  }

  /* ---------------- messages ---------------- */
  function paintBadge(n) {
    state.unread = n || 0;
    var badge = $('#msg-badge');
    if (!badge) return;
    badge.textContent = state.unread > 99 ? '99+' : String(state.unread);
    badge.hidden = !state.unread;
  }

  function applyMessages(res) {
    state.messages = res.items || [];
    paintBadge(res.unread);
    if (state.view === 'msgs') renderMain();
    return res;
  }

  function loadMessages() {
    return api
      .messages()
      .then(applyMessages)
      .catch(function (err) {
        if (err.status === 401) showLogin();
      });
  }

  function loadContent() {
    return api.content().then(function (data) {
      state.content = data;
      state.categories = data.categories || [];
      state.works = (data.works || []).map(function (w) {
        w.images = Array.isArray(w.images) && w.images.length ? w.images : w.image ? [w.image] : [];
        return w;
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var boot = $('#boot');
    api
      .session()
      .then(function (res) {
        if (!res.authed) return showLogin();
        return loadContent().then(showDash);
      })
      .catch(function () {
        boot.textContent = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — เปิดหน้าเว็บผ่าน start.cmd ก่อน';
        boot.style.color = '#a4382c';
      });

    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#login-password');
      var error = $('#login-error');
      var btn = $('#login-submit');
      error.textContent = '';
      btn.disabled = true;
      api
        .login(input.value)
        .then(function () {
          input.value = '';
          return loadContent().then(showDash);
        })
        .catch(function (err) {
          error.textContent = err.message;
          input.select();
        })
        .then(function () {
          btn.disabled = false;
        });
    });

    $('#logout').addEventListener('click', function () {
      if (state.dirty && !window.confirm('ยังมีแก้ไขที่ไม่ได้บันทึก — ออกจากระบบเลยไหม')) return;
      state.dirty = false;
      api.logout().then(function () {
        showLogin();
      });
    });

    $('#search').addEventListener('input', function (e) {
      state.q = e.target.value.trim().toLowerCase();
      renderList();
    });

    $('#new-work').addEventListener('click', function () {
      if (!guardDirty()) return;
      var cat = state.categories[0] ? state.categories[0].key : '';
      state.draft = {
        slug: '',
        name: '',
        category: cat,
        price: 0,
        short: '',
        lead: '',
        year: new Date().getFullYear(),
        badge: '',
        featured: false,
        description: '',
        details: [],
        materials: '',
        dims: '',
        options: null,
        images: []
      };
      state.originalSlug = null;
      state.isNew = true;
      state.dirty = false;
      state.view = 'edit';
      renderList();
      renderMain();
      var nameInput = $('#f-name');
      if (nameInput) nameInput.focus();
    });

    $('#manage-cats').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'cats';
      state.draft = null;
      renderList();
      renderMain();
    });

    $('#open-messages').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'msgs';
      renderMain();
      loadMessages();
    });

    $('#open-logo').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'logo';
      renderMain();
      loadSite();
    });

    $('#open-text').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'text';
      renderMain();
      loadPages();
    });

    $('#open-subs').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'subs';
      renderMain();
      loadSubs();
    });

    $('#open-password').addEventListener('click', openPasswordModal);

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (state.view === 'edit' && state.draft) saveDraft();
        if (state.view === 'cats') saveCategories();
        if (state.view === 'text') saveText();
      }
    });

    window.addEventListener('beforeunload', function (e) {
      if (!state.dirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  });

  function guardDirty() {
    if (!state.dirty) return true;
    return window.confirm('มีการแก้ไขที่ยังไม่ได้บันทึก — ทิ้งการแก้ไขไหม');
  }

  /* ---------------- list ---------------- */
  function renderList() {
    var list = $('#work-list');
    if (!list) return;
    var q = state.q;
    var items = state.works.filter(function (w) {
      if (!q) return true;
      return (w.name + ' ' + w.slug + ' ' + (w.short || '')).toLowerCase().indexOf(q) >= 0;
    });

    var draftIsNew = state.isNew && state.draft;
    var html =
      draftIsNew && !q
        ? '<li><button class="side__item" type="button" aria-current="true" data-new="1">' +
          '<span class="side__thumb"></span><span class="side__meta"><b>ผลงานใหม่ (ยังไม่บันทึก)</b><small>ฉบับร่าง</small></span></button></li>'
        : '';

    html += items
      .map(function (w) {
        var cat = state.categories.filter(function (c) {
          return c.key === w.category;
        })[0];
        var active = !state.isNew && state.originalSlug === w.slug;
        var thumb = w.images && w.images[0] ? '<img src="' + esc(w.images[0]) + '" alt="" />' : '';
        return (
          '<li><button class="side__item" type="button" data-slug="' +
          esc(w.slug) +
          '"' +
          (active ? ' aria-current="true"' : '') +
          '><span class="side__thumb">' +
          thumb +
          '</span><span class="side__meta"><b>' +
          esc(w.name) +
          '</b><small>' +
          esc(cat ? cat.label : 'ไม่ระบุหมวด') +
          ' · ' +
          money(w.price) +
          '</small></span></button></li>'
        );
      })
      .join('');

    list.innerHTML = html;
    $('#side-count').textContent = 'ทั้งหมด ' + state.works.length + ' ผลงาน';

    $$('.side__item', list).forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.new) {
          renderMain();
          return;
        }
        if (!guardDirty()) return;
        var slug = btn.dataset.slug;
        var work = state.works.filter(function (w) {
          return w.slug === slug;
        })[0];
        if (!work) return;
        state.draft = clone(work);
        state.originalSlug = work.slug;
        state.isNew = false;
        state.dirty = false;
        state.view = 'edit';
        renderList();
        renderMain();
      });
    });
  }

  /* ---------------- editor ---------------- */
  function renderMain() {
    var main = $('#main');
    if (!main) return;
    main.onclick = null;
    if (state.view === 'cats') return renderCategories(main);
    if (state.view === 'msgs') return renderMessages(main);
    if (state.view === 'logo') return renderLogo(main);
    if (state.view === 'text') return renderText(main);
    if (state.view === 'subs') return renderSubs(main);
    if (!state.draft) {
      main.innerHTML =
        '<div class="empty"><h2>ยังไม่ได้เลือกผลงาน</h2><p>เลือกผลงานจากรายการด้านซ้าย หรือกด “เพิ่มผลงานใหม่” เพื่อเริ่มต้น</p></div>';
      return;
    }
    renderEditor(main);
  }

  /* เก็บค่าที่พิมพ์ไว้ลง draft ก่อนวาดฟอร์มใหม่ (เช่น หลังอัปโหลดรูป) */
  function captureForm() {
    if (!state.draft || !$('#work-form')) return;
    var fresh = currentDraftFromForm();
    fresh.images = state.draft.images.slice(0, 8);
    state.draft = fresh;
  }

  function catOptions(selected) {
    return state.categories
      .map(function (c) {
        return '<option value="' + esc(c.key) + '"' + (c.key === selected ? ' selected' : '') + '>' + esc(c.label) + '</option>';
      })
      .join('');
  }

  function renderEditor(main) {
    var d = state.draft;
    var isNew = state.isNew;
    var opt = d.options || null;

    main.innerHTML =
      '<form class="editor" id="work-form" novalidate>' +
      '<div class="editor__head"><div><h1 class="editor__title">' +
      esc(isNew ? 'เพิ่มผลงานใหม่' : d.name || 'แก้ไขผลงาน') +
      '</h1><p class="editor__sub">' +
      (isNew ? 'กรอกรายละเอียดแล้วกดบันทึก ระบบจะสร้างลิงก์ให้อัตโนมัติ' : 'ลิงก์: work.html?slug=' + esc(d.slug)) +
      '</p></div><div class="editor__actions">' +
      (isNew ? '' : '<a class="btn btn--ghost btn--sm" href="work.html?slug=' + esc(d.slug) + '" target="_blank" rel="noopener">ดูหน้านี้</a>') +
      '<button class="btn btn--sm" type="submit" id="save-top">บันทึก</button>' +
      '</div></div>' +

      /* ---------- ข้อมูลหลัก ---------- */
      '<section class="card"><h2>ข้อมูลหลัก</h2><p class="card__hint">ชื่อ ราคา และคำอธิบายสั้นที่แสดงบนการ์ดผลงาน</p>' +
      '<div class="grid-2">' +
      '<label class="field"><span>ชื่อผลงาน *</span><input id="f-name" name="name" type="text" required value="' + esc(d.name) + '" placeholder="เช่น โซฟา เนินทราย" /></label>' +
      '<label class="field"><span>ลิงก์ (slug)</span><div class="slug-row"><input id="f-slug" name="slug" type="text" value="' +
      esc(d.slug) +
      '" placeholder="sofa-nern-sai" /><button class="btn btn--ghost btn--sm" type="button" id="gen-slug">สร้าง</button></div><small>ใช้ภาษาอังกฤษ พิมพ์ - คั่นได้</small></label>' +
      '</div>' +
      '<div class="grid-3">' +
      '<label class="field"><span>หมวดหมู่</span><select id="f-category" name="category">' + catOptions(d.category) + '</select></label>' +
      '<label class="field"><span>ราคาเริ่มต้น (บาท)</span><input id="f-price" name="price" type="number" min="0" step="500" value="' + esc(d.price) + '" /></label>' +
      '<label class="field"><span>ระยะผลิต</span><input id="f-lead" name="lead" type="text" value="' + esc(d.lead) + '" placeholder="5–7 สัปดาห์" /></label>' +
      '</div>' +
      '<div class="grid-3">' +
      '<label class="field"><span>ปีที่ออกแบบ</span><input id="f-year" name="year" type="number" min="1990" max="2100" value="' + esc(d.year) + '" /></label>' +
      '<label class="field"><span>ป้ายกำกับ</span><select id="f-badge" name="badge">' +
      '<option value=""' + (!d.badge ? ' selected' : '') + '>ไม่มี</option>' +
      '<option value="ใหม่"' + (d.badge === 'ใหม่' ? ' selected' : '') + '>ใหม่</option>' +
      '<option value="ขายดี"' + (d.badge === 'ขายดี' ? ' selected' : '') + '>ขายดี</option>' +
      '</select></label>' +
      '<label class="switch"><input id="f-featured" type="checkbox"' + (d.featured ? ' checked' : '') + ' /> แสดงในหน้าแรก</label>' +
      '</div>' +
      '<label class="field"><span>คำอธิบายสั้น (บรรทัดเดียว)</span><input id="f-short" name="short" type="text" value="' + esc(d.short) + '" placeholder="กำมะหยี่ 3 ที่นั่ง · เขียวมอส" /></label>' +
      '<label class="field"><span>คำอธิบายเต็ม</span><textarea id="f-description" name="description" rows="4">' + esc(d.description) + '</textarea></label>' +
      '<div class="ai-row"><button class="btn btn--ghost btn--sm" type="button" id="ai-describe">AI เขียนคำอธิบาย</button><span class="ai-row__hint">ให้ AI ช่วยร่างคำโปรย คำอธิบาย และรายการเด่นจากชื่อกับสเปกที่กรอก (ผ่าน RouterPlus)</span></div>' +
      '</section>' +

      /* ---------- รูปภาพ ---------- */
      '<section class="card"><h2>รูปภาพ</h2><p class="card__hint">รูปแรกคือภาพหลักที่ใช้บนการ์ด · อัปโหลดได้สูงสุด 8 รูปต่อผลงาน (jpg, png, webp ไม่เกิน 8 MB)</p>' +
      '<div class="shots" id="shots">' +
      d.images
        .map(function (src, i) {
          return (
            '<figure class="shot">' +
            (i === 0 ? '<span class="shot__tag">ภาพหลัก</span>' : '') +
            '<img src="' + esc(src) + '" alt="" />' +
            '<div class="shot__tools">' +
            (i > 0 ? '<button type="button" data-main="' + i + '">ตั้งเป็นหลัก</button>' : '<button type="button" disabled>ภาพหลัก</button>') +
            '<button type="button" data-left="' + i + '"' + (i === 0 ? ' disabled' : '') + '>←</button>' +
            '<button type="button" data-right="' + i + '"' + (i === d.images.length - 1 ? ' disabled' : '') + '>→</button>' +
            '<button type="button" class="is-danger" data-del="' + i + '">ลบ</button>' +
            '</div></figure>'
          );
        })
        .join('') +
      (d.images.length < 8
        ? '<label class="shot shot--add"><input id="file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden /><span><b>+</b>อัปโหลดรูป</span></label>'
        : '') +
      '</div><p class="drop-hint">ลากไฟล์รูปมาวางในกรอบนี้ก็ได้</p></section>' +

      /* ---------- สเปก ---------- */
      '<section class="card"><h2>รายละเอียดสินค้า</h2><p class="card__hint">ข้อมูลที่จะแสดงในตารางสเปกและ Accordion ใต้ภาพ</p>' +
      '<label class="field"><span>รายการเด่น (บรรทัดละ 1 ข้อ)</span><textarea id="f-details" name="details" rows="4" placeholder="นั่งได้ 3 คน / เบาะหนา 18 ซม.&#10;โครงไม้ยางพารา รับประกัน 5 ปี">' +
      esc((d.details || []).join('\n')) +
      '</textarea></label>' +
      '<div class="grid-2">' +
      '<label class="field"><span>ขนาด</span><input id="f-dims" name="dims" type="text" value="' + esc(d.dims) + '" placeholder="กว้าง 220 × ลึก 92 × สูง 78 ซม." /></label>' +
      '<label class="field"><span>วัสดุ</span><input id="f-materials" name="materials" type="text" value="' + esc(d.materials) + '" placeholder="โครงไม้ยางพารา ฟองน้ำ 32 กก./ลบ.ม." /></label>' +
      '</div>' +
      '<label class="switch"><input id="f-has-options" type="checkbox"' + (opt ? ' checked' : '') + ' /> มีตัวเลือกให้ลูกค้าเลือก (เช่น สีผ้า / ขนาด)</label>' +
      '<div class="grid-2" id="options-box"' + (opt ? '' : ' hidden') + '>' +
      '<label class="field"><span>ชื่อตัวเลือก</span><input id="f-option-name" type="text" value="' + esc(opt ? opt.name : 'วัสดุหุ้ม') + '" /></label>' +
      '<label class="field"><span>ตัวเลือก (บรรทัดละ 1 อย่าง)</span><textarea id="f-option-values" rows="3">' + esc(opt ? opt.values.join('\n') : '') + '</textarea></label>' +
      '</div></section>' +

      /* ---------- จัดการ ---------- */
      '<div class="editor__actions">' +
      '<button class="btn" type="submit">บันทึกผลงาน</button>' +
      '<button class="btn btn--ghost" type="button" id="reset-draft">ยกเลิกการแก้ไข</button>' +
      (!isNew ? '<button class="btn btn--danger" type="button" id="delete-work">ลบผลงานนี้</button>' : '') +
      '</div></form>';

    bindEditor();
  }

  function currentDraftFromForm() {
    var d = state.draft;
    var hasOpt = $('#f-has-options').checked;
    var values = $('#f-option-values')
      .value.split('\n')
      .map(function (v) {
        return v.trim();
      })
      .filter(Boolean);
    return {
      slug: slugify($('#f-slug').value),
      name: $('#f-name').value.trim(),
      category: $('#f-category').value,
      price: Number($('#f-price').value || 0),
      short: $('#f-short').value.trim(),
      lead: $('#f-lead').value.trim(),
      year: Number($('#f-year').value || new Date().getFullYear()),
      badge: $('#f-badge').value,
      featured: $('#f-featured').checked,
      description: $('#f-description').value.trim(),
      details: $('#f-details')
        .value.split('\n')
        .map(function (v) {
          return v.trim();
        })
        .filter(Boolean),
      materials: $('#f-materials').value.trim(),
      dims: $('#f-dims').value.trim(),
      options:
        hasOpt && $('#f-option-name').value.trim() && values.length
          ? { name: $('#f-option-name').value.trim(), values: values }
          : null,
      images: d.images.slice(0, 8)
    };
  }

  function markDirty() {
    if (state.dirty) return;
    state.dirty = true;
    var sub = $('.editor__sub');
    if (sub) sub.textContent += ' · ยังไม่บันทึก';
  }

  /* สร้างลิงก์อัตโนมัติเมื่อชื่อเป็นภาษาไทย (แปลงเป็น a-z ไม่ได้) */
  function autoSlug() {
    var base = slugify($('#f-name').value || '') || $('#f-category').value || 'work';
    var n = state.works.length + 1;
    var slug = base + '-' + n;
    while (
      state.works.some(function (w) {
        return w.slug === slug;
      })
    ) {
      n++;
      slug = base + '-' + n;
    }
    return slug;
  }

  function bindEditor() {
    var form = $('#work-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      saveDraft();
    });

    ['f-name', 'f-slug', 'f-category', 'f-price', 'f-lead', 'f-year', 'f-badge', 'f-short', 'f-description', 'f-details', 'f-dims', 'f-materials', 'f-option-name', 'f-option-values'].forEach(
      function (id) {
        var node = $('#' + id);
        if (node) node.addEventListener('input', markDirty);
      }
    );
    ['f-featured', 'f-badge', 'f-category'].forEach(function (id) {
      var node = $('#' + id);
      if (node) node.addEventListener('change', markDirty);
    });

    $('#f-has-options').addEventListener('change', function (e) {
      $('#options-box').hidden = !e.target.checked;
      markDirty();
    });

    $('#gen-slug').addEventListener('click', function () {
      $('#f-slug').value = autoSlug();
      markDirty();
    });

    $('#ai-describe').addEventListener('click', function () {
      var btn = this;
      var name = $('#f-name').value.trim();
      if (!name) {
        toast('กรอกชื่อผลงานก่อน แล้วค่อยให้ AI ช่วยเขียน', true);
        $('#f-name').focus();
        return;
      }
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'กำลังเขียน…';
      api
        .describe({
          name: name,
          category: $('#f-category').value,
          price: Number($('#f-price').value || 0),
          lead: $('#f-lead').value.trim(),
          short: $('#f-short').value.trim(),
          materials: $('#f-materials').value.trim(),
          dims: $('#f-dims').value.trim()
        })
        .then(function (res) {
          if (res.short) $('#f-short').value = res.short;
          if (res.description) $('#f-description').value = res.description;
          if (res.details && res.details.length) $('#f-details').value = res.details.join('\n');
          if (res.materials && !$('#f-materials').value.trim()) $('#f-materials').value = res.materials;
          if (res.dims && !$('#f-dims').value.trim()) $('#f-dims').value = res.dims;
          markDirty();
          toast('AI เขียนให้แล้ว — อ่านตรวจก่อนกดบันทึก');
        })
        .catch(function (err) {
          toast(err.message || 'AI ตอบไม่สำเร็จ', true);
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = label;
        });
    });

    $('#f-name').addEventListener('blur', function (e) {
      if (!$('#f-slug').value.trim()) {
        var base = slugify(e.target.value);
        if (base) $('#f-slug').value = base;
      }
    });

    $('#reset-draft').addEventListener('click', function () {
      if (!window.confirm('คืนค่ากลับเป็นข้อมูลที่บันทึกไว้ล่าสุดไหม')) return;
      state.dirty = false;
      if (state.isNew) {
        state.draft = null;
        renderMain();
        renderList();
        return;
      }
      var work = state.works.filter(function (w) {
        return w.slug === state.originalSlug;
      })[0];
      state.draft = work ? clone(work) : null;
      renderMain();
      renderList();
    });

    var del = $('#delete-work');
    if (del) {
      del.addEventListener('click', function () {
        if (!window.confirm('ลบ “' + state.draft.name + '” ออกจากเว็บไซต์? การลบย้อนกลับไม่ได้')) return;
        state.works = state.works.filter(function (w) {
          return w.slug !== state.originalSlug;
        });
        state.dirty = false;
        state.draft = null;
        state.originalSlug = null;
        api
          .save({ baseRev: state.content.rev, categories: state.categories, works: state.works })
          .then(function (saved) {
            state.content = saved;
            state.works = saved.works;
            state.categories = saved.categories;
            toast('ลบผลงานแล้ว');
            renderList();
            renderMain();
          })
          .catch(handleSaveError);
      });
    }

    bindShots();
  }

  function bindShots() {
    var box = $('#shots');
    if (!box) return;

    var input = $('#file-input');
    if (input) input.addEventListener('change', function (e) {
      uploadFiles(Array.prototype.slice.call(e.target.files));
    });

    box.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      captureForm();
      var d = state.draft;
      if (btn.dataset.main != null) {
        var i = Number(btn.dataset.main);
        var moved = d.images.splice(i, 1)[0];
        d.images.unshift(moved);
      } else if (btn.dataset.left) {
        var l = Number(btn.dataset.left);
        d.images[l] = d.images.splice(l - 1, 1, d.images[l])[0];
      } else if (btn.dataset.right) {
        var r = Number(btn.dataset.right);
        d.images[r] = d.images.splice(r + 1, 1, d.images[r])[0];
      } else if (btn.dataset.del) {
        if (!window.confirm('ลบรูปนี้ออกจากผลงาน?')) return;
        d.images.splice(Number(btn.dataset.del), 1);
      } else {
        return;
      }
      markDirty();
      renderMain();
    });

    box.addEventListener('dragover', function (e) {
      e.preventDefault();
    });
    box.addEventListener('drop', function (e) {
      e.preventDefault();
      var files = Array.prototype.slice.call(e.dataTransfer.files || []);
      uploadFiles(files);
    });
  }

  function uploadFiles(files) {
    if (!files.length) return;
    var room = 8 - state.draft.images.length;
    if (room <= 0) {
      toast('มีรูปครบ 8 รูปแล้ว', true);
      return;
    }
    var pending = files.slice(0, room).filter(function (f) {
      if (!/^image\/(jpeg|png|webp|avif)$/.test(f.type)) {
        toast('ไฟล์ ' + f.name + ' ไม่ใช่รูปที่รองรับ', true);
        return false;
      }
      if (f.size > 8 * 1024 * 1024) {
        toast('ไฟล์ ' + f.name + ' ใหญ่เกิน 8 MB', true);
        return false;
      }
      return true;
    });
    if (!pending.length) return;

    var queue = Promise.resolve();
    pending.forEach(function (file) {
      queue = queue.then(function () {
        return new Promise(function (resolve) {
          var reader = new FileReader();
          reader.onload = function () {
            var data = String(reader.result).split(',')[1];
            api
              .upload(file.name, data)
              .then(function (res) {
                captureForm();
                state.draft.images.push(res.url);
                markDirty();
                renderMain();
                toast('อัปโหลด ' + file.name + ' แล้ว');
              })
              .catch(function (err) {
                toast(err.message, true);
              })
              .then(resolve);
          };
          reader.onerror = function () {
            toast('อ่านไฟล์ ' + file.name + ' ไม่ได้', true);
            resolve();
          };
          reader.readAsDataURL(file);
        });
      });
    });
  }

  function saveDraft() {
    var draft = currentDraftFromForm();
    if (!draft.name) {
      toast('กรุณากรอกชื่อผลงาน', true);
      $('#f-name').focus();
      return;
    }
    if (!draft.slug) {
      draft.slug = autoSlug();
      $('#f-slug').value = draft.slug;
    }
    if (!draft.images.length) {
      toast('กรุณาอัปโหลดรูปอย่างน้อย 1 รูป', true);
      return;
    }

    var duplicated = state.works.some(function (w) {
      return w.slug === draft.slug && w.slug !== state.originalSlug;
    });
    if (duplicated) {
      toast('มีผลงานใช้ลิงก์นี้แล้ว — เปลี่ยนลิงก์ก่อนบันทึก', true);
      $('#f-slug').focus();
      return;
    }

    var works = state.works.slice();
    var idx = works.findIndex(function (w) {
      return w.slug === state.originalSlug;
    });
    if (idx >= 0) works[idx] = draft;
    else works.push(draft);

    var btn = $('#save-top');
    if (btn) btn.disabled = true;

    api
      .save({ baseRev: state.content.rev, categories: state.categories, works: works })
      .then(function (saved) {
        state.content = saved;
        state.categories = saved.categories;
        state.works = saved.works;
        state.originalSlug = draft.slug;
        state.isNew = false;
        state.dirty = false;
        state.draft = saved.works.filter(function (w) {
          return w.slug === draft.slug;
        })[0] || draft;
        toast('บันทึกแล้ว · รีเฟรชหน้าเว็บเพื่อดูผล');
        renderList();
        renderMain();
      })
      .catch(handleSaveError)
      .then(function () {
        var b = $('#save-top');
        if (b) b.disabled = false;
      });
  }

  function handleSaveError(err) {
    if (err.status === 409) {
      toast('ข้อมูลถูกแก้จากที่อื่น — กำลังโหลดข้อมูลล่าสุด', true);
      loadContent().then(function () {
        renderList();
        renderMain();
      });
      return;
    }
    if (err.status === 401) {
      toast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', true);
      showLogin();
      return;
    }
    toast(err.message, true);
  }

  /* ---------------- categories ---------------- */
  function renderCategories(main) {
    main.innerHTML =
      '<form class="editor" id="cat-form">' +
      '<div class="editor__head"><div><h1 class="editor__title">หมวดหมู่ผลงาน</h1><p class="editor__sub">ใช้จัดกลุ่มในหน้ารวมผลงานและตัวกรอง</p></div>' +
      '<div class="editor__actions"><button class="btn btn--ghost btn--sm" type="button" id="back-edit">กลับไปแก้ผลงาน</button><button class="btn btn--sm" type="submit">บันทึกหมวดหมู่</button></div></div>' +
      '<section class="card"><h2>รายการหมวด</h2><p class="card__hint">ลบหมวดที่มีผลงานอยู่ไม่ได้ — ย้ายผลงานไปหมวดอื่นก่อน</p>' +
      '<div id="cat-rows"></div>' +
      '<button class="btn btn--ghost btn--sm" type="button" id="add-cat" style="margin-top:14px">+ เพิ่มหมวด</button>' +
      '</section></form>';

    var rows = $('#cat-rows');
    function paint() {
      rows.innerHTML = state.categories
        .map(function (c, i) {
          var count = state.works.filter(function (w) {
            return w.category === c.key;
          }).length;
          return (
            '<div class="cat-row" data-i="' + i + '">' +
            '<label class="field"><span>ชื่อหมวด</span><input data-label type="text" value="' + esc(c.label) + '" /></label>' +
            '<label class="field"><span>คำโปรย</span><input data-blurb type="text" value="' + esc(c.blurb) + '" /></label>' +
            '<button class="btn btn--ghost btn--sm" type="button" data-remove="' + i + '"' + (count ? ' disabled title="มี ' + count + ' ผลงานในหมวดนี้"' : '') + '>ลบ</button>' +
            '</div>'
          );
        })
        .join('');
    }
    paint();

    rows.addEventListener('input', function (e) {
      var row = e.target.closest('.cat-row');
      if (!row) return;
      var i = Number(row.dataset.i);
      if (e.target.hasAttribute('data-label')) {
        var label = e.target.value;
        state.categories[i].label = label;
        if (!state.categories[i].key) state.categories[i].key = slugify(label) || 'cat-' + (i + 1);
      }
      if (e.target.hasAttribute('data-blurb')) state.categories[i].blurb = e.target.value;
      markDirty();
    });

    rows.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-remove]');
      if (!btn || btn.disabled) return;
      state.categories.splice(Number(btn.dataset.remove), 1);
      markDirty();
      paint();
    });

    $('#add-cat').addEventListener('click', function () {
      var n = state.categories.length + 1;
      state.categories.push({ key: 'cat-' + n + '-' + Date.now().toString(36).slice(-3), label: 'หมวดใหม่', blurb: '', image: '' });
      markDirty();
      paint();
    });

    $('#back-edit').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'edit';
      renderMain();
    });

    $('#cat-form').addEventListener('submit', function (e) {
      e.preventDefault();
      saveCategories();
    });
  }

  function saveCategories() {
    api
      .save({ baseRev: state.content.rev, categories: state.categories, works: state.works })
      .then(function (saved) {
        state.content = saved;
        state.categories = saved.categories;
        state.works = saved.works;
        state.dirty = false;
        toast('บันทึกหมวดหมู่แล้ว');
        state.view = 'edit';
        renderList();
        renderMain();
      })
      .catch(handleSaveError);
  }

  /* ---------------- messages view ---------------- */
  var THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var hh = ('0' + d.getHours()).slice(-2);
    var mm = ('0' + d.getMinutes()).slice(-2);
    return d.getDate() + ' ' + THAI_MONTHS[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' · ' + hh + ':' + mm;
  }

  function contactLink(contact) {
    var c = String(contact || '');
    if (/^[+\d][\d\s()-]{5,}$/.test(c)) {
      return '<a href="tel:' + esc(c.replace(/[^\d+]/g, '')) + '">' + esc(c) + '</a>';
    }
    if (c.indexOf('@') > 0) {
      return '<a href="mailto:' + esc(c) + '">' + esc(c) + '</a>';
    }
    return esc(c);
  }

  function msgCard(m) {
    var id = esc(m.id);
    return (
      '<article class="msg' +
      (m.read ? '' : ' is-unread') +
      '" data-id="' +
      id +
      '">' +
      '<header class="msg__head"><div class="msg__who"><b>' +
      esc(m.name) +
      '</b>' +
      (m.read ? '' : '<span class="msg__new">ใหม่</span>') +
      (m.piece ? '<span class="msg__tag">' + esc(m.piece) + '</span>' : '') +
      '</div><time class="msg__time">' +
      esc(formatDate(m.createdAt)) +
      '</time></header>' +
      '<p class="msg__contact">' +
      contactLink(m.contact) +
      '</p>' +
      (m.message
        ? '<p class="msg__body">' + esc(m.message).replace(/\n/g, '<br />') + '</p>'
        : '<p class="msg__body msg__body--empty">ไม่ได้ระบุรายละเอียด</p>') +
      '<footer class="msg__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" data-toggle="' +
      id +
      '">' +
      (m.read ? 'ทำเครื่องหมายว่ายังไม่อ่าน' : 'ทำเครื่องหมายว่าอ่านแล้ว') +
      '</button>' +
      (m.page ? '<span class="msg__page">จาก ' + esc(m.page) + '</span>' : '') +
      '<button class="btn btn--ghost btn--sm msg__del" type="button" data-del="' +
      id +
      '">ลบ</button>' +
      '</footer></article>'
    );
  }

  function renderMessages(main) {
    var list = state.messages;
    var unread = list.filter(function (m) {
      return !m.read;
    }).length;

    main.innerHTML =
      '<div class="msgs">' +
      '<div class="editor__head"><div><h1 class="editor__title">ข้อความจากลูกค้า</h1>' +
      '<p class="editor__sub">' +
      (list.length
        ? 'ทั้งหมด ' + list.length + ' ฉบับ · ยังไม่อ่าน ' + unread + ' ฉบับ'
        : 'ข้อความจากฟอร์มติดต่อจะมาแสดงที่นี่') +
      '</p></div><div class="editor__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" id="msg-refresh">รีเฟรช</button>' +
      (unread ? '<button class="btn btn--ghost btn--sm" type="button" id="msg-read-all">อ่านทั้งหมด</button>' : '') +
      '<button class="btn btn--ghost btn--sm" type="button" id="back-edit">กลับไปแก้ผลงาน</button>' +
      '</div></div>' +
      (list.length
        ? '<div class="msg-list">' + list.map(msgCard).join('') + '</div>'
        : '<div class="empty"><h2>ยังไม่มีข้อความ</h2><p>เมื่อลูกค้ากรอกฟอร์มในหน้า “ติดต่อ” ข้อความจะมาแสดงที่นี่</p></div>') +
      '</div>';

    var refresh = $('#msg-refresh');
    if (refresh) refresh.addEventListener('click', function () {
      loadMessages().then(function () {
        toast('รีเฟรชแล้ว');
      });
    });

    var readAll = $('#msg-read-all');
    if (readAll) readAll.addEventListener('click', function () {
      api.markAllMessages(true).then(applyMessages).catch(handleSaveError);
    });

    $('#back-edit').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'edit';
      renderMain();
    });

    main.onclick = function (e) {
      var toggle = e.target.closest('[data-toggle]');
      if (toggle) {
        var id = toggle.dataset.toggle;
        var item = state.messages.filter(function (m) {
          return m.id === id;
        })[0];
        if (!item) return;
        api.markMessage(id, !item.read).then(applyMessages).catch(handleSaveError);
        return;
      }
      var del = e.target.closest('[data-del]');
      if (del) {
        if (!window.confirm('ลบข้อความนี้ถาวร?')) return;
        api
          .removeMessage(del.dataset.del)
          .then(function (res) {
            applyMessages(res);
            toast('ลบข้อความแล้ว');
          })
          .catch(handleSaveError);
      }
    };
  }

  /* ---------------- โลโก้เว็บไซต์ ---------------- */
  function paintBrandLogo() {
    var mark = document.querySelector('.bar__mark');
    if (!mark) return;
    if (state.site.logo) {
      mark.classList.add('bar__mark--img');
      mark.innerHTML = '<img src="' + state.site.logo + '?v=' + Date.now() + '" alt="โลโก้ BAANELLE" />';
    } else {
      mark.classList.remove('bar__mark--img');
      mark.textContent = 'B';
    }
  }

  function loadSite() {
    return api
      .site()
      .then(function (res) {
        state.site = { logo: res.logo || '', icon: res.icon || '' };
        paintBrandLogo();
        if (state.view === 'logo') renderMain();
        return res;
      })
      .catch(function (err) {
        if (err.status === 401) showLogin();
        else toast(err.message, true);
      });
  }

  function logoCard(slot, title, hint, url, noneText) {
    return (
      '<section class="card logoedit">' +
      '<h2>' +
      title +
      '</h2><p class="card__hint">' +
      hint +
      '</p>' +
      '<div class="logoedit__preview">' +
      (url
        ? '<img src="' + url + '?v=' + Date.now() + '" alt="ตัวอย่างโลโก้" />'
        : '<span class="logoedit__none">' + noneText + '</span>') +
      '</div>' +
      '<div class="logoedit__actions">' +
      '<label class="btn btn--sm logoedit__pick">เลือกรูป<input type="file" accept="image/png,image/jpeg,image/webp" data-pick="' +
      slot +
      '" hidden /></label>' +
      (url
        ? '<button class="btn btn--ghost btn--sm" type="button" data-reset="' + slot + '">กลับไปใช้โลโก้เดิม</button>'
        : '') +
      '</div></section>'
    );
  }

  function renderLogo(main) {
    main.innerHTML =
      '<div class="logoedit-wrap">' +
      '<div class="editor__head"><div><h1 class="editor__title">โลโก้เว็บไซต์</h1>' +
      '<p class="editor__sub">อัปโหลดรูปโลโก้แล้วบันทึกได้ทุกเมื่อ — ทุกหน้าจะใช้รูปใหม่ทันที</p></div>' +
      '<div class="editor__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" id="logo-refresh">รีเฟรช</button>' +
      '<a class="btn btn--ghost btn--sm" href="index.html" target="_blank" rel="noopener">เปิดหน้าเว็บ</a>' +
      '<button class="btn btn--ghost btn--sm" type="button" id="back-edit">กลับไปแก้ผลงาน</button>' +
      '</div></div>' +
      logoCard(
        'logo',
        'โลโก้หัวเว็บ',
        'ไฟล์ PNG พื้นหลังโปร่งใส ความสูงประมาณ 120–200 px (ไม่เกิน 3 MB) รูปนี้จะแสดงแทนมาร์ก B และชื่อ BAANELLE ทั้งในหัวเว็บและท้ายเว็บ',
        state.site.logo,
        'ยังไม่ได้ตั้ง — เว็บกำลังใช้โลโก้ SVG เดิม'
      ) +
      logoCard(
        'icon',
        'ไอคอนแท็บเบราว์เซอร์ (favicon)',
        'รูปสี่เหลี่ยมจัตุรัส ไม่เกิน 512×512 px ถ้าไม่ตั้งจะใช้ favicon.svg เดิม',
        state.site.icon,
        'ยังไม่ได้ตั้ง — เว็บกำลังใช้ favicon.svg'
      ) +
      '<p class="logoedit__note">ถ้าเปลี่ยนรูปแล้วหน้าเว็บยังแสดงรูปเก่า ให้กด Ctrl+F5 ที่หน้าเว็บหนึ่งครั้ง (เบราว์เซอร์จำรูปเดิมไว้)</p>' +
      '</div>';

    var inputs = main.querySelectorAll('[data-pick]');
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].addEventListener('change', function (e) {
        var input = e.target;
        var slot = input.dataset.pick;
        var file = input.files && input.files[0];
        if (!file) return;
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
          toast('รับเฉพาะไฟล์ png, jpg หรือ webp', true);
          input.value = '';
          return;
        }
        if (file.size > 3 * 1024 * 1024) {
          toast('ไฟล์ใหญ่เกิน 3 MB กรุณาย่อรูปก่อน', true);
          input.value = '';
          return;
        }
        toast('กำลังบันทึกรูป…');
        var reader = new FileReader();
        reader.onload = function () {
          var data = String(reader.result).split(',')[1];
          api
            .saveLogo(slot, file.name, data)
            .then(function (res) {
              state.site = { logo: res.site.logo || '', icon: res.site.icon || '' };
              renderMain();
              toast('บันทึกโลโก้แล้ว');
            })
            .catch(function (err) {
              input.value = '';
              handleSaveError(err);
            });
        };
        reader.onerror = function () {
          toast('อ่านไฟล์ ' + file.name + ' ไม่ได้', true);
        };
        reader.readAsDataURL(file);
      });
    }

    main.onclick = function (e) {
      var reset = e.target.closest('[data-reset]');
      if (reset) {
        var slot = reset.dataset.reset;
        if (!window.confirm('กลับไปใช้โลโก้เดิมของเว็บ?')) return;
        api
          .clearLogo(slot)
          .then(function (res) {
            state.site = { logo: res.site.logo || '', icon: res.site.icon || '' };
            renderMain();
            toast('กลับไปใช้โลโก้เดิมแล้ว');
          })
          .catch(handleSaveError);
        return;
      }
      if (e.target.closest('#logo-refresh')) {
        loadSite().then(function () {
          toast('รีเฟรชแล้ว');
        });
        return;
      }
      if (e.target.closest('#back-edit')) {
        if (!guardDirty()) return;
        state.view = 'edit';
        renderMain();
      }
    };
  }

  /* ---------------- ผู้รับข่าวสาร ---------------- */
  function loadSubs() {
    return api
      .subscribers()
      .then(function (res) {
        state.subs = res.items || [];
        if (state.view === 'subs') renderMain();
        return res;
      })
      .catch(function (err) {
        if (err.status === 401) showLogin();
        else toast(err.message, true);
      });
  }

  function subRow(s) {
    return (
      '<li class="sub"><span class="sub__mail">' +
      esc(s.email) +
      '</span><span class="sub__meta">' +
      esc(formatDate(s.createdAt)) +
      (s.source ? ' · จากหน้า ' + esc(s.source) : '') +
      '</span><button class="btn btn--ghost btn--sm sub__del" type="button" data-del-sub="' +
      esc(s.id) +
      '">ลบ</button></li>'
    );
  }

  function renderSubs(main) {
    var list = state.subs;
    main.innerHTML =
      '<div class="msgs">' +
      '<div class="editor__head"><div><h1 class="editor__title">ผู้รับข่าวสาร</h1>' +
      '<p class="editor__sub">' +
      (list.length
        ? 'ทั้งหมด ' + list.length + ' อีเมล · จากกล่อง “ข่าวสารจากสตูดิโอ” ท้ายเว็บ'
        : 'อีเมลที่ลูกค้าสมัครรับข่าวสารจะมาแสดงที่นี่') +
      '</p></div><div class="editor__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" id="subs-refresh">รีเฟรช</button>' +
      (list.length
        ? '<button class="btn btn--ghost btn--sm" type="button" id="subs-copy">คัดลอกอีเมลทั้งหมด</button>'
        : '') +
      '<button class="btn btn--ghost btn--sm" type="button" id="back-edit">กลับไปแก้ผลงาน</button>' +
      '</div></div>' +
      (list.length
        ? '<ul class="subs">' + list.map(subRow).join('') + '</ul>'
        : '<div class="empty"><h2>ยังไม่มีผู้สมัคร</h2><p>เมื่อลูกค้ากรอกอีเมลในกล่อง “ข่าวสารจากสตูดิโอ” ท้ายเว็บ รายชื่อจะมาแสดงที่นี่</p></div>') +
      '</div>';

    $('#subs-refresh').addEventListener('click', function () {
      loadSubs().then(function () {
        toast('รีเฟรชแล้ว');
      });
    });

    $('#back-edit').addEventListener('click', function () {
      if (!guardDirty()) return;
      state.view = 'edit';
      renderMain();
    });

    var copy = $('#subs-copy');
    if (copy)
      copy.addEventListener('click', function () {
        var text = state.subs
          .map(function (s) {
            return s.email;
          })
          .join('\n');
        function done() {
          toast('คัดลอก ' + state.subs.length + ' อีเมลแล้ว');
        }
        function fail() {
          toast('คัดลอกไม่สำเร็จ — เลือกข้อความจากรายการเองได้', true);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fail);
          return;
        }
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          done();
        } catch (err) {
          fail();
        }
        document.body.removeChild(ta);
      });

    main.onclick = function (e) {
      var del = e.target.closest('[data-del-sub]');
      if (!del) return;
      if (!window.confirm('ลบอีเมลนี้ออกจากรายชื่อ?')) return;
      api
        .removeSubscriber(del.dataset.delSub)
        .then(function (res) {
          state.subs = res.items || [];
          renderMain();
          toast('ลบอีเมลแล้ว');
        })
        .catch(handleSaveError);
    };
  }

  /* ---------------- เนื้อหาหน้าเว็บ ---------------- */
  var TEXT_SCHEMA = (window.BAANELLE_TEXT && window.BAANELLE_TEXT.groups) || [];

  function loadPages() {
    return api
      .pages()
      .then(function (res) {
        state.pages = { rev: res.rev || 0, t: res.t || {}, updated: res.updated || '' };
        if (state.view === 'text') renderMain();
        return res;
      })
      .catch(function (err) {
        if (err.status === 401) showLogin();
        else toast(err.message, true);
      });
  }

  function textValue(field) {
    var v = state.pages.t[field.key];
    return typeof v === 'string' && v !== '' ? v : field.def;
  }

  function editedCount() {
    return Object.keys(state.pages.t || {}).length;
  }

  function textGroup(group) {
    return (
      '<section class="card textgroup">' +
      '<h2>' +
      esc(group.title) +
      '</h2>' +
      (group.hint ? '<p class="card__hint">' + esc(group.hint) + '</p>' : '') +
      '<div class="textgroup__fields">' +
      group.fields
        .map(function (f) {
          var isEdited = !!state.pages.t[f.key];
          var attrs = ' data-key="' + esc(f.key) + '" data-def="' + esc(f.def) + '"';
          var control =
            f.type === 'area'
              ? '<textarea' + attrs + ' rows="3">' + esc(textValue(f)) + '</textarea>'
              : '<input' + attrs + ' type="text" value="' + esc(textValue(f)) + '" />';
          return (
            '<label class="field textfield' +
            (isEdited ? ' is-edited' : '') +
            '"><span>' +
            esc(f.label) +
            (isEdited ? ' <em class="textfield__tag">แก้ไขแล้ว</em>' : '') +
            '</span>' +
            control +
            '</label>'
          );
        })
        .join('') +
      '</div></section>'
    );
  }

  function renderText(main) {
    var edited = editedCount();
    main.innerHTML =
      '<div class="textedit-wrap">' +
      '<div class="editor__head"><div><h1 class="editor__title">เนื้อหาหน้าเว็บ</h1>' +
      '<p class="editor__sub">แก้ข้อความบนหน้าเว็บได้เอง — ว่างไว้หมายถึงใช้ข้อความตั้งต้น (' +
      (edited ? 'แก้อยู่ ' + edited + ' ช่อง' : 'ยังไม่ได้แก้อะไร') +
      ')</p></div><div class="editor__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" id="text-refresh">รีเฟรช</button>' +
      '<a class="btn btn--ghost btn--sm" href="index.html" target="_blank" rel="noopener">เปิดหน้าเว็บ</a>' +
      '<button class="btn btn--ghost btn--sm" type="button" id="text-reset-all">ใช้ข้อความตั้งต้นทั้งหมด</button>' +
      '<button class="btn btn--sm" type="button" id="text-save">บันทึก</button>' +
      '</div></div>' +
      (TEXT_SCHEMA.length
        ? '<form class="textedit" id="text-form">' + TEXT_SCHEMA.map(textGroup).join('') + '</form>' +
          '<div class="logoedit__actions" style="margin-top:18px">' +
          '<button class="btn btn--sm" type="button" id="text-save-bottom">บันทึกทั้งหมด</button>' +
          '<button class="btn btn--ghost btn--sm" type="button" id="back-edit-2">กลับไปแก้ผลงาน</button>' +
          '</div>' +
          '<p class="logoedit__note">แก้เสร็จแล้วบันทึก จากนั้นรีเฟรชหน้าเว็บ (Ctrl+F5) เพื่อดูข้อความใหม่ · แก้ผลงาน/หมวดหมู่ได้ที่เมนูด้านซ้าย</p>'
        : '<div class="empty"><h2>ไม่พบรายการข้อความ</h2><p>ไฟล์ assets/js/text.js ถูกโหลดไม่ครบ กรุณารีเฟรชหน้า</p></div>') +
      '</div>';

    var form = $('#text-form');
    if (form) {
      form.addEventListener('input', function (e) {
        var input = e.target.closest('[data-key]');
        if (!input) return;
        state.dirty = true;
      });
    }

    main.onclick = function (e) {
      if (e.target.closest('#text-save') || e.target.closest('#text-save-bottom')) {
        saveText();
        return;
      }
      if (e.target.closest('#text-refresh')) {
        loadPages().then(function () {
          state.dirty = false;
          toast('รีเฟรชแล้ว');
        });
        return;
      }
      if (e.target.closest('#text-reset-all')) {
        if (!window.confirm('กลับไปใช้ข้อความตั้งต้นของทุกช่อง?')) return;
        saveText({});
        return;
      }
      if (e.target.closest('#back-edit-2')) {
        if (!guardDirty()) return;
        state.view = 'edit';
        renderMain();
      }
    };
  }

  function collectText() {
    var out = {};
    $$('[data-key]').forEach(function (input) {
      var key = input.dataset.key;
      var def = input.dataset.def || '';
      var value = input.value.replace(/\s+$/, '').replace(/^\s+/, '');
      if (!value || value === def) return;
      out[key] = value;
    });
    return out;
  }

  function saveText(fixed) {
    if (state.view !== 'text') return;
    var t = fixed || collectText();
    api
      .savePages({ baseRev: state.pages.rev, t: t })
      .then(function (res) {
        state.pages = { rev: res.rev || 0, t: res.t || {}, updated: res.updated || '' };
        state.dirty = false;
        renderMain();
        toast('บันทึกข้อความแล้ว');
      })
      .catch(function (err) {
        if (err.status === 409) {
          loadPages();
          toast('มีแก้ไขจากที่อื่น — โหลดข้อมูลใหม่แล้ว กรุณาแก้ซ้ำ', true);
          return;
        }
        handleSaveError(err);
      });
  }

  /* ---------------- password ---------------- */
  function openPasswordModal() {
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML =
      '<form class="modal__card"><h2>เปลี่ยนรหัสผ่าน</h2>' +
      '<label class="field"><span>รหัสผ่านเดิม</span><input name="current" type="password" required autocomplete="current-password" /></label>' +
      '<label class="field"><span>รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</span><input name="next" type="password" required minlength="6" autocomplete="new-password" /></label>' +
      '<div class="modal__actions"><button class="btn btn--ghost btn--sm" type="button" data-cancel>ยกเลิก</button><button class="btn btn--sm" type="submit">บันทึก</button></div>' +
      '</form>';
    document.body.appendChild(wrap);
    var form = wrap.querySelector('form');
    var first = form.querySelector('input[name="current"]');
    first.focus();

    function close() {
      wrap.remove();
    }
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) close();
    });
    form.querySelector('[data-cancel]').addEventListener('click', close);
    document.addEventListener(
      'keydown',
      function onEsc(e) {
        if (e.key === 'Escape') {
          close();
          document.removeEventListener('keydown', onEsc);
        }
      }
    );

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      api
        .password(form.current.value, form.next.value)
        .then(function () {
          close();
          state.dirty = false;
          toast('เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่');
          showLogin();
        })
        .catch(function (err) {
          toast(err.message, true);
        });
    });
  }
})();
