/* Trang Tùy biến Locket (v3): khách nhập username rồi tự đổi Khung Widget · Photobooth · Caption */
(() => {
    'use strict';

    const dataEl = document.getElementById('czData');
    if (!dataEl) return;
    let D;
    try { D = JSON.parse(dataEl.textContent || '{}'); } catch { return; }

    const $ = (id) => document.getElementById(id);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
    const resolveUrl = (u) => {
        u = String(u || '').trim();
        if (!u) return '';
        if (/^https?:\/\//i.test(u)) return u;
        return (D.mainOrigin || 'https://trankhoadiem99er.github.io') + '/' + u.replace(/^\/+/, '');
    };

    // ------------------------------------------------------------- thông báo
    const toastEl = $('czToast');
    let toastTimer = 0;
    const toast = (msg, isErr) => {
        if (!toastEl) return alert(msg);
        toastEl.textContent = msg;
        toastEl.classList.toggle('is-err', !!isErr);
        toastEl.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toastEl.hidden = true; }, isErr ? 6000 : 4200);
    };
    // Trả về chính nút để giữ lại tham chiếu: sau "await" thì e.currentTarget đã rỗng nên không dùng lại được
    const busy = (btn, on, text) => {
        if (!btn) return btn;
        if (on) {
            btn.dataset.idle = btn.textContent;
            btn.textContent = text || 'Đang xử lý...';
            btn.disabled = true;
        } else {
            if (btn.dataset.idle) btn.textContent = btn.dataset.idle;
            btn.disabled = false;
        }
        return btn;
    };

    // tải khung PNG riêng: thu nhỏ về tối đa 1080px ngay trên máy cho nhẹ
    const shrink = (file) => new Promise((resolve) => {
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return resolve(file);
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            const max = 1080;
            const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            if (k >= 1 && file.size <= 1.5 * 1024 * 1024) { URL.revokeObjectURL(url); return resolve(file); }
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.naturalWidth * k);
            cv.height = Math.round(img.naturalHeight * k);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(url);
            cv.toBlob((blob) => {
                if (blob && blob.type === 'image/webp') resolve(new File([blob], 'khung.webp', { type: 'image/webp' }));
                else cv.toBlob((png) => resolve(png ? new File([png], 'khung.png', { type: 'image/png' }) : file), 'image/png');
            }, 'image/webp', 0.92);
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
    });


    // ------------------------------------------------------------ gọi máy chủ
    const call = async (path, body, isForm) => {
        const opts = { method: 'POST', headers: { 'X-CSRF-Token': D.csrf, Accept: 'application/json' }, credentials: 'same-origin' };
        if (isForm) {
            body.append('_csrf', D.csrf);
            opts.body = body;
        } else {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body || {});
        }
        try {
            const res = await fetch(D.api + path, opts);
            const data = await res.json().catch(() => ({}));
            if (res.status === 419) return { ok: false, data: { error: 'Phiên đã hết hạn. Tải lại trang rồi thử lại nhé.' } };
            if (res.status === 413) return { ok: false, data: { error: 'File quá lớn so với giới hạn của máy chủ.' } };
            return { ok: res.ok && !!data.success, data };
        } catch {
            return { ok: false, data: { error: 'Lỗi kết nối. Kiểm tra mạng rồi thử lại.' } };
        }
    };

    // ================================================================ TAB
    const tabs = $$('[data-tz-tab]');
    const panels = $$('[data-tz-panel]');
    let currentTab = tabs[0]?.dataset.tzTab || '';
    const showTab = (key) => {
        if (!panels.some((p) => p.dataset.tzPanel === key)) key = tabs[0]?.dataset.tzTab || '';
        currentTab = key;
        tabs.forEach((t) => {
            const on = t.dataset.tzTab === key;
            t.classList.toggle('active', on);
            t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panels.forEach((p) => { p.hidden = p.dataset.tzPanel !== key; });
        refreshBars();
    };
    tabs.forEach((t) => t.addEventListener('click', (e) => {
        e.preventDefault();
        history.replaceState(null, '', '#' + t.dataset.tzTab);
        showTab(t.dataset.tzTab);
    }));
    window.addEventListener('hashchange', () => showTab(location.hash.replace('#', '')));

    // ======================================================= BƯỚC 1: KẾT NỐI
    let state = null; // trạng thái tài khoản đang tùy chỉnh
    const connectForm = $('czConnectForm');
    const userInput = $('czUser');
    const connectErr = $('czConnectErr');

    const focusConnect = (msg) => {
        $('czConnect')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => userInput?.focus(), 350);
        $('czConnect')?.classList.add('is-shake');
        setTimeout(() => $('czConnect')?.classList.remove('is-shake'), 600);
        if (msg) toast(msg);
    };
    $$('[data-focus-connect]').forEach((b) => b.addEventListener('click', () => focusConnect()));

    const applyConnectedUi = () => {
        const on = !!state;
        connectForm.hidden = on;
        $('czConnected').hidden = !on;
        $$('[data-need-user]').forEach((el) => { el.hidden = on; });
        $$('[data-need-connect]').forEach((el) => { el.hidden = !on; });
        if (on) {
            $('czName').textContent = state.name || state.username;
            $('czHandle').textContent = '@' + state.username;
            const ava = $('czAva');
            ava.textContent = (state.name || state.username || '?').slice(0, 1).toUpperCase();
            if (state.avatar) {
                const img = document.createElement('img');
                img.src = state.avatar;
                img.alt = '';
                img.referrerPolicy = 'no-referrer';
                img.onerror = () => img.remove();
                ava.append(img);
            }
        }
        sampleUi.onState();
        frameUi.onState();
        capUi.onState();
        pbUi.onState();
        refreshBars();
    };

    const connect = async (username, silent) => {
        const btn = $('czConnectBtn');
        connectErr.hidden = true;
        busy(btn, true, 'Đang kiểm tra...');
        const r = await call('/connect', { username });
        busy(btn, false);
        if (!r.ok) {
            if (!silent) {
                connectErr.textContent = r.data.error || 'Không kết nối được tài khoản.';
                connectErr.hidden = false;
            }
            state = null;
            applyConnectedUi();
            return false;
        }
        state = r.data.state;
        applyConnectedUi();
        if (!silent) toast('Đã kết nối @' + state.username + '. Giờ chọn mục muốn đổi nhé!');
        return true;
    };

    connectForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = (userInput.value || '').trim();
        if (!v) {
            connectErr.textContent = 'Nhập username hoặc dán link Locket của bạn.';
            connectErr.hidden = false;
            userInput.focus();
            return;
        }
        connect(v, false);
    });

    $('czSwitch')?.addEventListener('click', async () => {
        if ((capUi.dirty || pbUi.dirty) && !confirm('Thay đổi chưa lưu sẽ mất. Vẫn đổi tài khoản?')) return;
        await call('/disconnect', {});
        state = null;
        capUi.dirty = false;
        pbUi.dirty = false;
        applyConnectedUi();
        userInput.value = '';
        focusConnect();
    });

    // ============================================== THANH LƯU (cuối màn hình)
    const refreshBars = () => {
        $$('.tz-savebar').forEach((bar) => {
            const key = bar.dataset.bar;
            let show = !!state && key === currentTab;
            if (key === 'khung') show = show && !!frameUi.selected;
            bar.hidden = !show;
        });
        document.body.classList.toggle('has-savebar', $$('.tz-savebar').some((b) => !b.hidden));
    };
    $$('[data-proxy]').forEach((b) => b.addEventListener('click', () => $(b.dataset.proxy)?.click()));

    // ======================================================== KHUNG WIDGET
    const frameUi = (() => {
        const ui = { selected: null };
        const grid = $('czFrameGrid');
        if (!grid) {
            ui.onState = () => {};
            return ui;
        }
        const preview = $('czFramePreview');
        const overlay = $('czFrameOverlay');
        const scale = $('czScale');
        let place = 'below';
        let cat = '';

        const updatePreview = () => {
            if (!ui.selected) return;
            overlay.src = ui.selected.img;
            overlay.hidden = false;
            $('czFrameHint').hidden = true;
            overlay.style.transform = 'scale(' + (Number(scale.value) / 100) + ')';
            preview.dataset.place = place;
            preview.classList.remove('is-empty');
            $('czFrameName').textContent = ui.selected.name;
            $('czFrameBarTxt').textContent = 'Đã chọn: ' + ui.selected.name;
        };

        const select = (card) => {
            $$('.frame-card', grid).forEach((c) => c.classList.toggle('selected', c === card));
            ui.selected = { id: card.dataset.pickFrame, name: card.dataset.frameName, img: card.dataset.frameImg };
            updatePreview();
            refreshBars();
            if (window.matchMedia('(min-width: 901px)').matches) return;
            if (!state) focusConnect('Khung đẹp đó! Nhập username để gắn cho tài khoản của bạn.');
        };
        grid.addEventListener('click', (e) => {
            const card = e.target.closest('.frame-card');
            if (card) select(card);
        });

        $$('#czFrameBox .tz-seg button').forEach((b) => b.addEventListener('click', () => {
            place = b.dataset.place;
            $$('#czFrameBox .tz-seg button').forEach((x) => {
                x.classList.toggle('on', x === b);
                x.setAttribute('aria-checked', x === b ? 'true' : 'false');
            });
            updatePreview();
        }));
        scale.addEventListener('input', () => {
            $('czScaleOut').textContent = scale.value + '%';
            updatePreview();
        });

        // lọc + tìm
        const applyFilter = () => {
            const q = fold($('czFrameSearch')?.value || '');
            let shown = 0;
            $$('.frame-card', grid).forEach((c) => {
                const okCat = cat === '' || c.dataset.frameCat === cat;
                const okQ = q === '' || fold(c.dataset.frameName).includes(q);
                c.hidden = !(okCat && okQ);
                if (!c.hidden) shown++;
            });
            $('czFrameNoRes').hidden = shown > 0 || $$('.frame-card', grid).length === 0;
        };
        $$('.tz-chip[data-frame-cat]').forEach((chip) => chip.addEventListener('click', () => {
            cat = chip.dataset.frameCat || '';
            $$('.tz-chip[data-frame-cat]').forEach((c) => c.classList.toggle('active', c === chip));
            applyFilter();
        }));
        $('czFrameSearch')?.addEventListener('input', applyFilter);

        // áp dụng / gỡ
        $('czFrameApply').addEventListener('click', async (e) => {
            if (!ui.selected) return toast('Bấm chọn một khung trước nhé.');
            if (!state) return focusConnect('Nhập username Locket để gắn khung cho tài khoản của bạn.');
            const btn = e.currentTarget;
            busy(btn, true, 'Đang gắn khung...');
            const r = await call('/frame', { action: 'set', frameId: ui.selected.id, placement: place, scale: Number(scale.value) });
            busy(btn, false);
            if (!r.ok) return toast(r.data.error || 'Không gắn được khung.', true);
            state.frame.current = { id: ui.selected.id, name: ui.selected.name, img: ui.selected.img, placement: place, scale: Number(scale.value) };
            showCurrent();
            toast(r.data.message || 'Đã gắn khung!');
        });
        $('czFrameReset').addEventListener('click', async (e) => {
            if (!state) return;
            if (!confirm('Gỡ khung riêng và dùng lại khung mặc định của shop?')) return;
            const bz1 = busy(e.currentTarget, true, 'Đang gỡ...');
            const r = await call('/frame', { action: 'reset' });
            busy(bz1, false);
            if (!r.ok) return toast(r.data.error || 'Không gỡ được khung.', true);
            state.frame.current = null;
            showCurrent();
            toast(r.data.message || 'Đã gỡ khung.');
        });

        const showCurrent = () => {
            const cur = state && state.frame && state.frame.current;
            $('czFrameCurrent').hidden = !cur;
            if (cur) {
                $('czFrameCurImg').src = cur.img;
                $('czFrameCurName').textContent = cur.name;
            }
        };

        // "Khung của tôi"
        const renderMine = () => {
            $$('.frame-card[data-frame-cat="mine"]', grid).forEach((c) => c.remove());
            const mine = (state && state.frame && state.frame.mine) || [];
            mine.slice().reverse().forEach((f) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'frame-card';
                b.dataset.pickFrame = f.id;
                b.dataset.frameName = f.name;
                b.dataset.frameImg = f.img;
                b.dataset.frameCat = 'mine';
                b.innerHTML = '<span class="frame-badge frame-badge-mine">Của tôi</span><span class="frame-thumb"><img src="' + esc(f.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span><b>' + esc(f.name) + '</b>';
                grid.prepend(b);
            });
            $('czMineChip').hidden = mine.length === 0;
            $('czMineCount').textContent = String(mine.length);
            applyFilter();
        };

        $('czFrameUploadLbl')?.addEventListener('click', (e) => {
            if (!state) {
                e.preventDefault();
                focusConnect('Nhập username trước, khung tải lên sẽ gắn cho tài khoản đó.');
            }
        });
        $('czFrameFile')?.addEventListener('change', async (e) => {
            const input = e.currentTarget;
            const raw = input.files && input.files[0];
            input.value = '';
            if (!raw || !state) return;
            if (!/^image\/(png|jpeg|webp)$/.test(raw.type)) return toast('Chỉ nhận ảnh PNG, JPG hoặc WebP.', true);
            const lbl = $('czFrameUploadLbl');
            lbl.classList.add('is-busy');
            toast('Đang xử lý ảnh khung...');
            const file = await shrink(raw);
            if (file.size > Math.min(D.uploadLimit || 1e9, 10e6)) {
                lbl.classList.remove('is-busy');
                return toast('Ảnh vẫn quá lớn sau khi nén. Hãy dùng ảnh nhỏ hơn.', true);
            }
            const fd = new FormData();
            fd.append('file', file);
            fd.append('placement', place);
            fd.append('scale', scale.value);
            const r = await call('/frame-upload', fd, true);
            lbl.classList.remove('is-busy');
            if (!r.ok) return toast(r.data.error || 'Tải khung thất bại.', true);
            if (r.data.state) state = r.data.state;
            renderMine();
            showCurrent();
            toast(r.data.message || 'Đã tải khung!');
        });

        ui.onState = () => {
            renderMine();
            showCurrent();
            $('czFrameUploadLbl').classList.toggle('is-locked', !state);
        };
        return ui;
    })();

    // ============================================ ẢNH MẪU TRONG KHUNG XEM TRƯỚC
    // Chưa kết nối: capybara. Đã nhập username: ảnh đại diện Locket của khách (bấm "Đổi ảnh mẫu" để xem capybara).
    const sampleUi = (() => {
        const capys = Array.isArray(D.samples) ? D.samples : [];
        let idx = 0;
        const list = () => (state && state.avatar ? [state.avatar].concat(capys) : capys);
        const paint = () => {
            const L = list();
            if (!L.length) return;
            idx = ((idx % L.length) + L.length) % L.length;
            const src = L[idx];
            const isAva = !!(state && state.avatar && src === state.avatar);
            $$('[data-sample-photo]').forEach((el) => {
                const img = el.querySelector('img');
                if (!img) return;
                if (isAva) img.referrerPolicy = 'no-referrer';
                if (img.getAttribute('src') !== src) img.src = src;
                el.classList.toggle('is-avatar', isAva);
                img.onerror = isAva ? () => { if (state) state.avatar = ''; idx = 0; paint(); } : null;
            });
            $$('[data-sample-n]').forEach((n) => { n.textContent = '(' + (idx + 1) + '/' + L.length + ')'; });
        };
        $$('[data-sample-swap]').forEach((b) => b.addEventListener('click', () => { idx++; paint(); }));
        return { paint, onState: () => { idx = 0; paint(); } };
    })();

    // ============================================================= CAPTION
    // Biểu tượng Apple (SF Symbols): tên gửi lên Locket + hình vẽ để xem trước trên web
    const SF_CATS = [['hot', 'Hot Locket'], ['vip', 'Biểu cảm & VIP'], ['nature', 'Thiên nhiên'], ['object', 'Đồ vật']];
    const SFI = {
        'heart.fill': ['Trái tim', 'hot', '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>'],
        'flame.fill': ['Ngọn lửa', 'hot', '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'],
        'star.fill': ['Ngôi sao', 'hot', '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>'],
        'sparkles': ['Lấp lánh', 'hot', '<path d="M11 3l1.8 4.9L17.7 9.7l-4.9 1.8L11 16.4l-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M19 14l.8 2.2 2.2.8-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z"/>'],
        'camera.fill': ['Máy ảnh', 'hot', '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>'],
        'music.note': ['Nốt nhạc', 'hot', '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'],
        'face.smiling': ['Mặt cười', 'vip', '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>'],
        'crown.fill': ['Vương miện', 'vip', '<path d="M2 6l4 11h12l4-11-6 5-4-7-4 7z"/><path d="M6 21h12"/>'],
        'trophy.fill': ['Cúp vàng', 'vip', '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0z"/>'],
        'hand.thumbsup.fill': ['Ngón cái', 'vip', '<path d="M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z"/>'],
        'checkmark.seal.fill': ['Tích xanh', 'vip', '<path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'],
        'sun.max.fill': ['Mặt trời', 'nature', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>'],
        'moon.fill': ['Mặt trăng', 'nature', '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>'],
        'bolt.fill': ['Tia sét', 'nature', '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'],
        'cloud.fill': ['Đám mây', 'nature', '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>'],
        'leaf.fill': ['Chiếc lá', 'nature', '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6 2.4-.5 4.9-2 5.9-3"/>'],
        'snowflake': ['Bông tuyết', 'nature', '<path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>'],
        'bell.fill': ['Chuông', 'object', '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'],
        'shield.fill': ['Khiên', 'object', '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'],
        'flag.fill': ['Lá cờ', 'object', '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>'],
        'pin.fill': ['Ghim', 'object', '<path d="M12 17v5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V17h14v-1.8a2 2 0 0 0-1.1-1.8l-1.8-.9A2 2 0 0 1 15 10.8V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z"/>'],
        'paperplane.fill': ['Máy bay giấy', 'object', '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>'],
        'message.fill': ['Tin nhắn', 'object', '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>'],
        'gift.fill': ['Hộp quà', 'object', '<path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>'],
        'lock.fill': ['Ổ khóa', 'object', '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'],
        'mappin.and.ellipse': ['Địa điểm', 'object', '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>'],
        'clock.fill': ['Đồng hồ', 'object', '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'],
        'cup.and.saucer.fill': ['Cà phê', 'object', '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2"/>'],
    };
    const sfSvg = (name) => (SFI[name]
        ? '<svg class="sf-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SFI[name][2] + '</svg>'
        : '<i>◆</i>');
    const EMOJIS = ['❤️', '✨', '🔥', '👑', '🌸', '⚡', '☕', '🌟', '🍀', '🍓', '🧸', '📸', '😊', '🥰', '😎', '🎧'];
    const PALETTES = [
        ['Hoàng Hôn', '#FF416C', '#FF4B2B'], ['Cực Quang', '#00C9FF', '#92FE9D'], ['Kẹo Bông Pastel', '#A18CD1', '#FBC2EB'],
        ['Neon Cyber', '#7F00FF', '#E100FF'], ['Đào Sữa', '#FFB199', '#FF0844'], ['Mật Ong', '#F7971E', '#FFD200'],
        ['Biển Sâu', '#2E3192', '#1BFFFF'], ['Rừng Xanh', '#11998E', '#38EF7D'], ['Cam Locket', '#F59E0B', '#EA580C'],
        ['Đêm Huyền Bí', '#0F2027', '#2C5364'], ['Dâu Tây', '#EC008C', '#FC6767'], ['Socola', '#5D4037', '#A1887F'],
    ];
    const FG = { white: '#FFFFFF', dark: '#111827' };

    // màu: độ sáng tương đối theo chuẩn W3C (WCAG) để tự chọn màu chữ dễ đọc
    const lum = (hexc) => {
        const n = parseInt(hexc.slice(1), 16);
        return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
            .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    };
    const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const autoFg = (colors) => {
        const worst = (fg) => Math.min(...colors.map((c) => contrast(fg, c)));
        return worst(FG.white) >= worst(FG.dark) ? FG.white : FG.dark;
    };
    const toHex = (h, s2, l) => {
        s2 /= 100; l /= 100;
        const k = (n) => (n + h / 30) % 12;
        const a = s2 * Math.min(l, 1 - l);
        const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
        return ('#' + f(0) + f(8) + f(4)).toUpperCase();
    };
    const toHsl = (hexc) => {
        const n = parseInt(hexc.slice(1), 16);
        const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
        let h = 0, s2 = 0;
        if (mx !== mn) {
            const d = mx - mn;
            s2 = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
            h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
        }
        return [h, s2 * 100, l * 100];
    };

    const capUi = (() => {
        const ui = { dirty: false };
        const listEl = $('czCapList');
        if (!listEl) {
            ui.onState = () => {};
            return ui;
        }
        let caps = [];
        let extraFolders = [];
        const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toUpperCase() : d);
        const newId = (dyn) => (dyn ? 'caption:nd_' : 'cap_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const secOf = (c) => (c.section && String(c.section).trim()) || 'Caption của tôi';
        const isSpecial = (c) => c.id === 'caption:breaking_news' || c.id === 'caption:quote';

        const shopIds = () => (state && state.captions && state.captions.shopIds) || [];
        const shopOk = () => !state || !state.captions || state.captions.shopOk !== false;
        const setDirty = (v) => {
            ui.dirty = v;
            $('czCapBarTxt').textContent = v ? '● Có thay đổi chưa lưu' : (caps.length ? caps.length + ' caption riêng · đã lưu' : 'Bạn đang dùng caption của shop');
            $('czCapBarTxt').classList.toggle('is-dirty', v);
            if ($('czCapMineN')) $('czCapMineN').textContent = String(caps.length);
            // Nút xóa chỉ hiện khi bạn đã có caption riêng được lưu
            if ($('czCapReset')) $('czCapReset').hidden = !(state && state.captions && state.captions.custom);
        };
        window.addEventListener('beforeunload', (e) => {
            if (ui.dirty || pbUi.dirty) { e.preventDefault(); e.returnValue = ''; }
        });

        const chip = (c) => {
            const colors = (Array.isArray(c.colors) ? c.colors : []).map((x) => hex(x, '')).filter(Boolean);
            const cols = colors.length ? colors : ['#F59E0B', '#EA580C'];
            const bgCss = cols.length > 1 && cols.some((x) => x !== cols[0]) ? 'linear-gradient(135deg,' + cols.join(',') + ')' : cols[0];
            const bg = c.background_image ? '<img src="' + esc(resolveUrl(c.background_image)) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
            let icon = '';
            if (c.icon_type === 'emoji' && c.emoji) icon = '<i>' + esc(c.emoji) + '</i>';
            else if (c.icon_type === 'sf_symbol' && c.sf_symbol) icon = sfSvg(c.sf_symbol);
            const text = c.text ? '<span>' + esc(c.text) + '</span>' : (c.background_image ? '<span class="cap-gif">GIF</span>' : '<span class="cap-ph">(trống)</span>');
            return '<span class="cap-chip' + (c.background_image ? ' has-bg' : '') + '" style="background:' + esc(bgCss) + ';--fg:' + esc(hex(c.textColor, '#FFFFFF')) + '">' + bg + icon + text + '</span>';
        };

        const sections = () => {
            const order = [];
            caps.forEach((c) => { const s = secOf(c); if (!order.includes(s)) order.push(s); });
            extraFolders.forEach((s) => { if (!order.includes(s)) order.push(s); });
            return order;
        };

        const render = () => {
            const secs = sections();
            if (secs.length === 0) {
                listEl.innerHTML = '<div class="tz-empty cap-empty"><p>Bạn chưa có caption riêng. Caption của shop vẫn dùng bình thường. Bấm <b>＋ Caption chữ</b> để tạo cái đầu tiên của bạn!</p></div>';
            } else {
                listEl.innerHTML = secs.map((s, si) => {
                    const items = caps.map((c, i) => ({ c, i })).filter((x) => secOf(x.c) === s);
                    return '<div class="cap-folder" data-sec="' + esc(s) + '">'
                        + '<div class="cap-folder-head"><span class="cap-folder-name">📁 ' + esc(s) + ' <small>' + items.length + '</small></span>'
                        + '<span class="cap-folder-tools">'
                        + '<button type="button" data-fact="up" ' + (si === 0 ? 'disabled' : '') + ' aria-label="Đưa thư mục lên">↑</button>'
                        + '<button type="button" data-fact="down" ' + (si === secs.length - 1 ? 'disabled' : '') + ' aria-label="Đưa thư mục xuống">↓</button>'
                        + '<button type="button" data-fact="rename">Đổi tên</button>'
                        + '<button type="button" data-fact="add" class="is-add">＋ Thêm vào đây</button>'
                        + '</span></div>'
                        + (items.length ? '<ol class="cap-items">' + items.map((x, k) => '<li class="cap-item" data-i="' + x.i + '">'
                            + '<button type="button" class="cap-item-main" data-act="edit" aria-label="Sửa caption">' + chip(x.c) + '<em class="cap-edit-hint">✏️ Sửa</em></button>'
                            + '<span class="cap-item-tools">'
                            + '<button type="button" data-act="up" ' + (k === 0 ? 'disabled' : '') + ' aria-label="Lên">↑</button>'
                            + '<button type="button" data-act="down" ' + (k === items.length - 1 ? 'disabled' : '') + ' aria-label="Xuống">↓</button>'
                            + '<button type="button" data-act="dup" aria-label="Nhân bản">⧉</button>'
                            + '<button type="button" data-act="del" class="is-del" aria-label="Xóa">✕</button>'
                            + '</span></li>').join('') + '</ol>'
                            : '<p class="cap-folder-empty">Thư mục trống. Bấm “＋ Thêm vào đây”.</p>')
                        + '</div>';
                }).join('');
            }
            if (!ui.dirty) setDirty(false);
        };

        // thao tác trong danh sách
        listEl.addEventListener('click', (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            const folder = btn.closest('.cap-folder');
            const sec = folder ? folder.dataset.sec : '';
            if (btn.dataset.fact) {
                const secs = sections();
                const si = secs.indexOf(sec);
                if (btn.dataset.fact === 'add') return openEditor(null, 'text', sec);
                if (btn.dataset.fact === 'rename') {
                    const name = (prompt('Tên thư mục mới:', sec) || '').trim().slice(0, 60);
                    if (!name || name === sec) return;
                    caps.forEach((c) => { if (secOf(c) === sec) c.section = name; });
                    extraFolders = extraFolders.map((f) => (f === sec ? name : f));
                } else {
                    const to = btn.dataset.fact === 'up' ? si - 1 : si + 1;
                    if (to < 0 || to >= secs.length) return;
                    [secs[si], secs[to]] = [secs[to], secs[si]];
                    const next = [];
                    secs.forEach((s) => caps.forEach((c) => { if (secOf(c) === s) next.push(c); }));
                    caps = next;
                    extraFolders = secs.filter((s) => !caps.some((c) => secOf(c) === s));
                }
                setDirty(true);
                return render();
            }
            const li = btn.closest('.cap-item');
            if (!li) return;
            const i = Number(li.dataset.i);
            const act = btn.dataset.act;
            if (act === 'edit') return openEditor(i);
            const same = caps.map((c, k) => k).filter((k) => secOf(caps[k]) === secOf(caps[i]));
            const pos = same.indexOf(i);
            if (act === 'up' && pos > 0) { const j = same[pos - 1]; [caps[i], caps[j]] = [caps[j], caps[i]]; }
            if (act === 'down' && pos < same.length - 1) { const j = same[pos + 1]; [caps[i], caps[j]] = [caps[j], caps[i]]; }
            if (act === 'dup') {
                const copy = JSON.parse(JSON.stringify(caps[i]));
                copy.id = newId(!!copy.background_image);
                if (copy.overlay_id) copy.overlay_id = copy.id;
                caps.splice(i + 1, 0, copy);
            }
            if (act === 'del') {
                if (!confirm('Xóa caption này?')) return;
                caps.splice(i, 1);
            }
            setDirty(true);
            render();
        });

        // thanh nút thêm
        $$('[data-cap-add]').forEach((b) => b.addEventListener('click', () => {
            if (!state) return focusConnect('Nhập username trước để tạo caption riêng.');
            const kind = b.dataset.capAdd;
            if (kind === 'folder') {
                const name = (prompt('Tên thư mục mới (vd: Crush, Tâm trạng, VIP):', '') || '').trim().slice(0, 60);
                if (!name) return;
                if (!sections().includes(name)) extraFolders.push(name);
                setDirty(true);
                return render();
            }
            openEditor(null, kind === 'dynamic' ? 'dynamic' : 'text');
        }));

        // ------------------------------------------------- hộp tạo / sửa caption
        const modal = $('czCapModal');
        let editing = null; // { index|null, data, dynamic, mode, fg, sfCat }
        const draft = () => editing.data;

        const cols = () => {
            const c = (Array.isArray(draft().colors) ? draft().colors : []).map((x) => hex(x, '')).filter(Boolean);
            return c.length ? c : ['#F59E0B', '#EA580C'];
        };
        const setCols = (arr) => { draft().colors = arr.slice(0, 4); };
        const applyFg = () => {
            if (editing.fg === 'white') draft().textColor = FG.white;
            else if (editing.fg === 'dark') draft().textColor = FG.dark;
            else if (editing.fg === 'auto') draft().textColor = autoFg(cols());
            $$('#czFgSeg button').forEach((b) => { const on = b.dataset.fg === editing.fg; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
        };
        const paintPreview = () => {
            if (editing.mode === 'solid') { const c = cols()[0]; draft().colors = [c, c]; }
            applyFg();
            $('czCapPrev').innerHTML = chip(draft());
            const n = (draft().text || '').length;
            $('czCapCount').textContent = '(' + n + '/120)';
        };
        const pills = (segId, attr, val) => $$('#' + segId + ' button').forEach((b) => {
            const on = b.dataset[attr] === val;
            b.classList.toggle('on', on);
            b.setAttribute('aria-checked', on ? 'true' : 'false');
        });

        // màu: các ô màu + công cụ
        const renderColors = () => {
            const c = cols();
            const list = editing.mode === 'solid' ? [c[0]] : c;
            $('czColorPills').innerHTML = list.map((x, i) => '<label class="cz-cpill"><input type="color" value="' + esc(x) + '" data-ci="' + i + '" aria-label="Màu ' + (i + 1) + '">'
                + '<span class="cz-sw" style="background:' + esc(x) + '"></span><b>' + esc(x) + '</b>'
                + (editing.mode === 'gradient' && list.length > 2 ? '<button type="button" class="cz-cdel" data-cdel="' + i + '" aria-label="Bỏ màu này">✕</button>' : '') + '</label>').join('')
                + (editing.mode === 'gradient' && list.length < 4 ? '<button type="button" class="cz-cadd" id="czColorAdd">+ Thêm màu</button>' : '');
            $$('[data-grad-only]').forEach((b) => { b.hidden = editing.mode !== 'gradient'; });
            $$('#czPalettes button').forEach((b) => b.classList.toggle('on', b.dataset.pal === c.slice(0, 2).join(',')));
        };
        const setMode = (mode) => {
            editing.mode = mode;
            pills('czModeSeg', 'mode', mode);
            if (mode === 'solid') { const c = cols()[0]; setCols([c, c]); }
            else if (cols().every((x) => x === cols()[0])) { const [h, s2, l] = toHsl(cols()[0]); setCols([cols()[0], toHex((h + 28) % 360, Math.min(100, s2 + 5), Math.max(18, l - 14))]); }
            renderColors();
            paintPreview();
        };
        $('czPalettes').innerHTML = PALETTES.map(([n, a, b]) => '<button type="button" data-pal="' + a + ',' + b + '"><i style="background:linear-gradient(135deg,' + a + ',' + b + ')"></i>' + esc(n) + '</button>').join('');
        $('czPalettes').addEventListener('click', (e) => {
            const b = e.target.closest('[data-pal]');
            if (!b) return;
            const [a, c] = b.dataset.pal.split(',');
            setCols(editing.mode === 'solid' ? [a, a] : [a, c]);
            renderColors();
            paintPreview();
        });
        $('czColorPills').addEventListener('input', (e) => {
            const inp = e.target.closest('input[type=color]');
            if (!inp) return;
            const c = cols();
            const v = inp.value.toUpperCase();
            c[Number(inp.dataset.ci)] = v;
            setCols(editing.mode === 'solid' ? [v, v] : c);
            const lbl = inp.closest('.cz-cpill');
            lbl.querySelector('.cz-sw').style.background = v;
            lbl.querySelector('b').textContent = v;
            paintPreview();
        });
        $('czColorPills').addEventListener('click', (e) => {
            if (e.target.closest('#czColorAdd')) {
                const c = cols();
                const [h, s2, l] = toHsl(c[c.length - 1]);
                c.push(toHex((h + 40) % 360, s2, l));
                setCols(c);
                renderColors();
                return paintPreview();
            }
            const del = e.target.closest('[data-cdel]');
            if (del) {
                e.preventDefault();
                const c = cols();
                c.splice(Number(del.dataset.cdel), 1);
                setCols(c);
                renderColors();
                paintPreview();
            }
        });
        $$('[data-ctool]').forEach((b) => b.addEventListener('click', () => {
            const c = cols();
            if (b.dataset.ctool === 'reverse') setCols(c.slice().reverse());
            if (b.dataset.ctool === 'blend') {
                // Pha màu: tạo dải chuyển mượt từ màu đầu tiên
                const [h, s2, l] = toHsl(c[0]);
                setCols([c[0], toHex((h + 24) % 360, Math.min(100, s2 + 4), Math.max(16, l - 16))].concat(c.length > 2 ? [toHex((h + 48) % 360, s2, Math.max(12, l - 26))] : []));
            }
            if (b.dataset.ctool === 'random') {
                if (editing.mode === 'solid') { const x = toHex(Math.floor(Math.random() * 360), 70 + Math.random() * 25, 45 + Math.random() * 15); setCols([x, x]); }
                else { const p = PALETTES[Math.floor(Math.random() * PALETTES.length)]; setCols([p[1], p[2]]); }
            }
            renderColors();
            paintPreview();
        }));
        $$('#czModeSeg button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
        $$('#czFgSeg button').forEach((b) => b.addEventListener('click', () => { editing.fg = b.dataset.fg; paintPreview(); }));

        // biểu tượng
        const renderSf = () => {
            $('czSfCats').innerHTML = SF_CATS.map(([k, n]) => '<button type="button" data-sfcat="' + k + '" class="' + (editing.sfCat === k ? 'on' : '') + '">' + esc(n) + '</button>').join('');
            $('czSfGrid').innerHTML = Object.entries(SFI).filter(([, v]) => v[1] === editing.sfCat)
                .map(([name, v]) => '<button type="button" data-sf="' + name + '" class="' + (draft().sf_symbol === name ? 'on' : '') + '" title="' + name + '">' + sfSvg(name) + '<small>' + esc(v[0]) + '</small></button>').join('');
        };
        const setIcon = (type) => {
            draft().icon_type = type;
            pills('czIconSeg', 'icon', type);
            $$('[data-icon-pane]').forEach((p) => { p.hidden = p.dataset.iconPane !== type; });
            if (type === 'sf_symbol') {
                if (!draft().sf_symbol || !SFI[draft().sf_symbol]) draft().sf_symbol = draft().sf_symbol || 'heart.fill';
                renderSf();
            }
            if (type === 'emoji' && !draft().emoji) { draft().emoji = '❤️'; $('czCapEmoji').value = '❤️'; }
            paintPreview();
        };
        $('czSfCats').addEventListener('click', (e) => {
            const b = e.target.closest('[data-sfcat]');
            if (!b) return;
            editing.sfCat = b.dataset.sfcat;
            renderSf();
        });
        $('czSfGrid').addEventListener('click', (e) => {
            const b = e.target.closest('[data-sf]');
            if (!b) return;
            draft().sf_symbol = b.dataset.sf;
            $$('#czSfGrid button').forEach((x) => x.classList.toggle('on', x === b));
            paintPreview();
        });
        $('czEmojiQuick').innerHTML = EMOJIS.map((x) => '<button type="button" data-emoji="' + x + '">' + x + '</button>').join('');
        $('czEmojiQuick').addEventListener('click', (e) => {
            const b = e.target.closest('[data-emoji]');
            if (!b) return;
            draft().emoji = b.dataset.emoji;
            $('czCapEmoji').value = b.dataset.emoji;
            paintPreview();
        });
        $('czCapEmoji').addEventListener('input', (e) => { draft().emoji = e.target.value.trim(); paintPreview(); });
        $$('#czIconSeg button').forEach((b) => b.addEventListener('click', () => setIcon(b.dataset.icon)));

        // loại chú thích: màu / động
        const setType = (dyn) => {
            editing.dynamic = dyn;
            pills('czTypeSeg', 'type', dyn ? 'dynamic' : 'color');
            $('czDynBox').hidden = !dyn;
            $('czTextOpt').hidden = !dyn;
            if (!dyn) { delete draft().background_image; delete draft().overlay_id; if (draft().id.startsWith('caption:nd_')) draft().id = newId(false); }
            else if (!draft().overlay_id) { if (!draft().id.startsWith('caption:nd_')) draft().id = newId(true); draft().overlay_id = draft().id; }
            $$('#czPresets [data-preset]').forEach((x) => x.classList.remove('on'));
            paintPreview();
        };
        $$('#czTypeSeg button').forEach((b) => b.addEventListener('click', () => setType(b.dataset.type === 'dynamic')));

        // thư mục có sẵn
        const renderSecChips = () => {
            const secs = sections().slice();
            ((state && state.captions && state.captions.shopSections) || []).forEach((x) => { if (!secs.includes(x)) secs.push(x); });
            $('czSecWrap').hidden = secs.length === 0;
            $('czSecChips').innerHTML = secs.map((x) => '<button type="button" data-sec="' + esc(x) + '" class="' + (x === draft().section ? 'on' : '') + '">📁 ' + esc(x) + '</button>').join('');
        };
        $('czSecChips').addEventListener('click', (e) => {
            const b = e.target.closest('[data-sec]');
            if (!b) return;
            draft().section = b.dataset.sec;
            $('czCapSection').value = b.dataset.sec;
            renderSecChips();
        });

        const openEditor = (index, kind, section) => {
            const base = index !== null && index !== undefined
                ? JSON.parse(JSON.stringify(caps[index]))
                : { id: newId(kind === 'dynamic'), text: '', textColor: '#FFFFFF', colors: ['#FF416C', '#FF4B2B'], icon_type: 'none', section: section || (kind === 'dynamic' ? '🎬 Nền Động' : (sections()[0] || 'Caption của tôi')) };
            const special = isSpecial(base);
            const c0 = (Array.isArray(base.colors) ? base.colors : []).map((x) => hex(x, '')).filter(Boolean);
            const tc = hex(base.textColor, '#FFFFFF');
            editing = {
                index: index ?? null,
                data: base,
                dynamic: false,
                mode: c0.length > 1 && c0.some((x) => x !== c0[0]) ? 'gradient' : (c0.length ? 'solid' : 'gradient'),
                fg: tc === FG.white ? 'white' : (tc === FG.dark ? 'dark' : 'custom'),
                sfCat: (SFI[base.sf_symbol] || [])[1] || 'hot',
            };
            $('czCapModalTitle').textContent = index != null ? (special ? '✏️ Sửa ' + base.text : '✏️ Sửa chú thích caption') : '🎨 Tạo chú thích caption mới';
            $('czTypeSeg').closest('.cz-row').hidden = special;
            $('czCapText').value = base.text || '';
            $('czCapText').disabled = special;
            $('czCapSection').value = secOf(base);
            base.section = secOf(base);
            $('czCapEmoji').value = base.emoji || '';
            $('czCapErr').hidden = true;
            renderSecChips();
            setType(kind === 'dynamic' || !!base.background_image);
            if (base.background_image) $$('#czPresets [data-preset]').forEach((x) => x.classList.toggle('on', (D.presets || [])[Number(x.dataset.preset)]?.raw === base.background_image));
            setIcon(['emoji', 'sf_symbol'].includes(base.icon_type) ? base.icon_type : 'none');
            setMode(editing.mode);
            modal.hidden = false;
            document.body.classList.add('cz-modal-open');
            modal.querySelector('.cz-sheet-body').scrollTop = 0;
            setTimeout(() => (special ? $('czCapSection') : $('czCapText')).focus?.({ preventScroll: true }), 80);
        };
        const closeEditor = () => {
            modal.hidden = true;
            document.body.classList.remove('cz-modal-open');
            editing = null;
        };
        $$('[data-cz-close]', modal).forEach((b) => b.addEventListener('click', closeEditor));
        modal.addEventListener('click', (e) => { if (e.target === modal) closeEditor(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeEditor(); });

        $('czCapText').addEventListener('input', (e) => { draft().text = e.target.value; paintPreview(); });
        $('czCapSection').addEventListener('input', (e) => { draft().section = e.target.value; renderSecChips(); });

        // nền động: chọn mẫu hoặc tải lên
        $('czPresets').addEventListener('click', (e) => {
            const b = e.target.closest('[data-preset]');
            if (!b) return;
            const p = (D.presets || [])[Number(b.dataset.preset)];
            if (!p) return;
            draft().background_image = p.raw;
            if (Array.isArray(p.colors) && p.colors.length >= 2) setCols(p.colors.slice(0, 2).map((x) => hex(x, '#111827')));
            $$('#czPresets [data-preset]').forEach((x) => x.classList.toggle('on', x === b));
            renderColors();
            paintPreview();
        });
        $('czCapFile').addEventListener('change', async (e) => {
            const input = e.currentTarget;
            const file = input.files && input.files[0];
            input.value = '';
            if (!file) return;
            const lim = { 'video/mp4': 15e6, 'image/gif': 8e6, 'image/png': 5e6, 'image/jpeg': 5e6, 'image/webp': 5e6 }[file.type];
            if (!lim) return toast('Chỉ nhận GIF, MP4, JPG, PNG, WebP.', true);
            if (file.size > Math.min(lim, D.uploadLimit || 1e12)) return toast('File quá lớn (tối đa ' + (Math.min(lim, D.uploadLimit || 1e12) / 1e6).toFixed(1) + 'MB).', true);
            const lbl = input.closest('label');
            lbl.classList.add('is-busy');
            const fd = new FormData();
            fd.append('file', file);
            const r = await call('/caption-upload', fd, true);
            lbl.classList.remove('is-busy');
            if (!r.ok) return toast(r.data.error || 'Tải file thất bại.', true);
            if (!editing) return;
            draft().background_image = r.data.url;
            setCols(['#111827', '#0F172A']);
            $$('#czPresets [data-preset]').forEach((x) => x.classList.remove('on'));
            renderColors();
            paintPreview();
            toast('Đã tải nền động lên!');
        });

        $('czCapOk').addEventListener('click', () => {
            const d = draft();
            d.section = (d.section || '').trim().slice(0, 60) || 'Caption của tôi';
            d.text = (d.text || '').trim();
            if (d.icon_type === 'emoji' && !d.emoji) d.icon_type = 'none';
            if (d.icon_type === 'sf_symbol' && !d.sf_symbol) d.icon_type = 'none';
            if (d.icon_type !== 'emoji') delete d.emoji;
            if (d.icon_type !== 'sf_symbol') delete d.sf_symbol;
            if (editing.mode === 'solid') { const c = cols()[0]; d.colors = [c, c]; }
            if (editing.dynamic && !d.background_image) return showErr('Chọn một nền động hoặc tải GIF/MP4 của bạn.');
            if (!editing.dynamic && !isSpecial(d) && !d.text) return showErr('Nhập nội dung caption.');
            if (editing.index === null) caps.push(d);
            else caps[editing.index] = d;
            extraFolders = extraFolders.filter((f) => f !== d.section);
            closeEditor();
            setDirty(true);
            render();
            toast('Đã cập nhật. Nhớ bấm "Lưu vào Locket" nhé!');
        });
        const showErr = (m) => { $('czCapErr').textContent = m; $('czCapErr').hidden = false; $('czCapErr').scrollIntoView({ block: 'nearest' }); };

        // lưu / về mặc định
        $('czCapSave').addEventListener('click', async (e) => {
            if (!state) return focusConnect();
            if (!shopOk()) return toast('Chưa tải được caption của shop nên chưa lưu được. Bạn tải lại trang sau ít phút nhé.', true);
            if (caps.length === 0 && !(state.captions && state.captions.custom)) return toast('Bạn chưa tạo caption riêng nào để lưu.', true);
            const bz2 = busy(e.currentTarget, true, 'Đang lưu...');
            const r = await call('/captions', { captions: caps });
            busy(bz2, false);
            if (!r.ok) return toast(r.data.error || 'Lưu caption thất bại.', true);
            if (r.data.captions) {
                state.captions = r.data.captions;
                caps = JSON.parse(JSON.stringify(state.captions.mine || []));
            }
            extraFolders = [];
            ui.dirty = false;
            render();
            setDirty(false);
            toast(r.data.message || 'Đã lưu caption!');
        });
        $('czCapReset').addEventListener('click', async (e) => {
            if (!state) return;
            if (!confirm('Xóa toàn bộ caption riêng của bạn? Caption của shop vẫn giữ nguyên.')) return;
            const bz3 = busy(e.currentTarget, true, 'Đang đặt lại...');
            const r = await call('/captions-reset', {});
            busy(bz3, false);
            if (!r.ok) return toast(r.data.error || 'Không đặt lại được.', true);
            if (r.data.state) state = r.data.state;
            ui.dirty = false;
            ui.onState();
            toast(r.data.message || 'Đã về mặc định.');
        });

        ui.onState = () => {
            // Mẫu Tin Nóng / Trích Dẫn đã bỏ: nếu bộ cũ của khách còn thì không hiện (lần lưu tới sẽ tự gỡ)
            caps = state ? JSON.parse(JSON.stringify((state.captions && (state.captions.mine || state.captions.list)) || [])).filter((c) => !isSpecial(c)) : [];
            extraFolders = [];
            ui.dirty = false;
            if ($('czCapWarn')) $('czCapWarn').hidden = shopOk();
            render();
            setDirty(false);
        };
        return ui;
    })();

    // ========================================================== PHOTOBOOTH
    const pbUi = (() => {
        const ui = { dirty: false, onState: () => {} };
        const grid = $('czPbGrid');
        if (!grid) return ui;
        const editable = !!D.pbEditable;
        const LIMIT = 24;
        const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
        let cat = '';
        let expanded = false;
        let previewCard = null;
        let savedKey = '';
        const cards = () => $$('.pb-card', grid);
        const isOn = (c) => c.classList.contains('on');
        const setOn = (c, on) => {
            c.classList.toggle('on', on);
            c.querySelector('.pb-check')?.setAttribute('aria-pressed', on ? 'true' : 'false');
        };
        const key = () => cards().filter(isOn).map((c) => c.dataset.pbId).sort().join('|');

        // Ảnh khung tải lỗi (404, bị chặn…) → quay về hình xám thay vì ô trống / icon ảnh vỡ
        const imgFallback = (im) => {
            const th = im.closest('.pb-thumb');
            if (!th) return;
            im.remove();
            if (!th.querySelector('.pb-strip')) th.insertAdjacentHTML('afterbegin', '<span class="pb-strip" aria-hidden="true"><i></i><i></i><i></i></span>');
        };
        grid.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) imgFallback(e.target); }, true);
        $$('.pb-thumb img', grid).forEach((im) => { if (im.complete && im.naturalWidth === 0 && im.getAttribute('src')) imgFallback(im); });
        $('czPbMockFrame')?.addEventListener('error', (e) => { e.target.hidden = true; });

        // ---- thanh lưu
        const count = () => {
            if (!editable || !$('czPbBarTxt')) return;
            const all = cards();
            const n = all.filter(isOn).length;
            ui.dirty = !!state && key() !== savedKey;
            const txt = $('czPbBarTxt');
            txt.textContent = (ui.dirty ? '● Có thay đổi chưa lưu · ' : '') + 'Đã bật ' + n + '/' + all.length + ' khung' + (state && !ui.dirty ? ' · đồng bộ cho @' + state.username : '');
            txt.classList.toggle('is-dirty', ui.dirty);
            $('czPbAll').textContent = n === all.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả';
        };

        // ---- xem thử trong khung mô phỏng
        const mockWrap = $('czPbMockWrap');
        const closeSheet = () => {
            mockWrap?.classList.remove('is-sheet');
            document.body.classList.remove('cz-modal-open');
        };
        const openSheet = () => {
            if (!mockWrap) return;
            const r = $('czPbMock').getBoundingClientRect();
            if (r.top >= 0 && r.bottom <= window.innerHeight) return; // đang thấy rồi
            mockWrap.classList.add('is-sheet');
            document.body.classList.add('cz-modal-open');
        };
        $('czPbMockClose')?.addEventListener('click', closeSheet);
        mockWrap?.addEventListener('click', (e) => { if (e.target === mockWrap) closeSheet(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mockWrap?.classList.contains('is-sheet')) closeSheet(); });

        const syncToggle = () => {
            const t = $('czPbMockToggle');
            if (!t) return;
            t.hidden = !state || !editable || !previewCard;
            if (!previewCard) return;
            const on = isOn(previewCard);
            t.classList.toggle('on', on);
            t.textContent = on ? '✓ Đang bật trong camera · bấm để tắt' : '＋ Bật khung này trong camera';
        };
        // ---- mô phỏng chụp: mỗi ô ảnh một capybara khác nhau, khung luôn nằm trên cùng
        const CAN = Number(D.pbCanvas) || 1254;
        const CAPYS = Array.isArray(D.pbCapys) && D.pbCapys.length ? D.pbCapys : (Array.isArray(D.samples) ? D.samples : []);
        const SLOT_BG = ['#FFE3EC', '#DDF3F0', '#FFF1C9', '#E6E0FF', '#FFE0CC', '#D9ECFF', '#E4F5D2', '#FFD9E8'];
        let capyOff = 0;
        const parseGeo = (str) => {
            const out = [];
            String(str || '').split(';').forEach((g) => {
                const q = g.split(',').map(Number);
                if (q.length === 4 && q.every(Number.isFinite) && q[2] > 0 && q[3] > 0) out.push(q);
            });
            return out.slice(0, 12);
        };
        // Chưa biết vị trí ô (khung khách tự tải, khung mới): chia đều theo số ô
        const fallbackGeo = (n) => {
            n = Math.max(1, Math.min(n || 1, 12));
            if (n === 1) return [[0, 0, CAN, CAN]];
            const cols = n <= 3 ? 1 : 2;
            const rows = Math.ceil(n / cols);
            const pad = CAN * 0.06;
            const gap = CAN * 0.03;
            const cw = (CAN - pad * 2 - gap * (cols - 1)) / cols;
            const ch = (CAN - pad * 2 - gap * (rows - 1)) / rows;
            const out = [];
            for (let i = 0; i < n; i++) {
                const c = i % cols;
                const r = Math.floor(i / cols);
                out.push([pad + c * (cw + gap), pad + r * (ch + gap), cw, ch].map(Math.round));
            }
            return out;
        };
        const renderStage = (card) => {
            const box = $('czPbSlots');
            if (!box || !CAPYS.length) return 0;
            let geo = parseGeo(card.dataset.pbGeo);
            if (!geo.length) geo = fallbackGeo(Number(card.dataset.pbSlots || 1));
            const pc = (v) => (v / CAN * 100).toFixed(2) + '%';
            box.textContent = '';
            // ô nhỏ chồng lên ô lớn thì vẽ sau để vẫn thấy (mỗi ô vẫn giữ capybara theo thứ tự gốc)
            const drawOrder = geo.map((q, i) => i).sort((a, b) => (geo[b][2] * geo[b][3]) - (geo[a][2] * geo[a][3]));
            drawOrder.forEach((i) => {
                const q = geo[i];
                const d = document.createElement('div');
                d.className = 'pb-sl';
                d.style.left = pc(q[0]);
                d.style.top = pc(q[1]);
                d.style.width = pc(q[2]);
                d.style.height = pc(q[3]);
                d.style.background = SLOT_BG[(i + capyOff) % SLOT_BG.length];
                const im = document.createElement('img');
                im.alt = '';
                im.draggable = false;
                im.src = CAPYS[(i + capyOff) % CAPYS.length];
                d.appendChild(im);
                box.appendChild(d);
            });
            const sw = $('czPbSwapN');
            if (sw) sw.textContent = '(' + ((capyOff % CAPYS.length) + 1) + '/' + CAPYS.length + ')';
            return geo.length;
        };
        $('czPbSwap')?.addEventListener('click', () => {
            capyOff = (capyOff + 1) % Math.max(CAPYS.length, 1);
            if (previewCard) renderStage(previewCard);
        });

        const preview = (card, fromUser) => {
            previewCard = card;
            cards().forEach((c) => c.classList.toggle('is-preview', c === card));
            const f = $('czPbMockFrame');
            if (card.dataset.pbImg) { f.src = card.dataset.pbImg; f.hidden = false; } else f.hidden = true;
            $('czPbMockName').textContent = card.dataset.pbName || '';
            const shown = renderStage(card);
            // Có toạ độ ô thì số ô = số capybara đang hiện (khung ghép đôi có 2 ô trống dù Locket tính 1 lượt chụp)
            const n = card.dataset.pbGeo ? shown : Number(card.dataset.pbSlots || 0);
            $('czPbMockSlots').hidden = !n;
            $('czPbMockSlots').textContent = n + ' ô ảnh';
            const cl = card.dataset.pbFolder || card.dataset.pbCatlabel || '';
            $('czPbMockCat').hidden = !cl;
            $('czPbMockCat').textContent = (/^\p{Extended_Pictographic}/u.test(cl) ? '' : '📁 ') + cl;
            syncToggle();
            if (fromUser && isMobile()) openSheet();
        };
        const toggle = (card) => {
            if (!state) return focusConnect('Nhập username trước để bật / tắt khung Photobooth của bạn.');
            setOn(card, !isOn(card));
            count();
            syncToggle();
        };
        grid.addEventListener('click', (e) => {
            const card = e.target.closest('.pb-card');
            if (!card) return;
            if (e.target.closest('.pb-check')) return toggle(card);
            preview(card, true);
        });
        $('czPbMockToggle')?.addEventListener('click', () => previewCard && toggle(previewCard));

        // ---- lọc theo thư mục + tìm + "Xem tất cả"
        const search = $('czPbSearch');
        const chipLabel = (chip) => (chip ? chip.childNodes[0].textContent.trim() : '');
        const apply = () => {
            const q = fold(search?.value || '');
            const limit = cat === '' && q === '' && !expanded ? LIMIT : Infinity;
            let matched = 0;
            cards().forEach((c) => {
                let okCat = cat === '';
                if (cat === '__mine') okCat = c.dataset.mine === '1';
                else if (cat.startsWith('__f:')) okCat = c.dataset.pbFolder === cat.slice(4);
                else if (cat !== '') okCat = c.dataset.pbCat === cat;
                const hay = fold([c.dataset.pbName, c.dataset.pbCatlabel, c.dataset.pbFolder, c.dataset.pbSlots > 0 ? c.dataset.pbSlots + ' o' : ''].join(' '));
                const match = okCat && (q === '' || hay.includes(q));
                if (match) matched++;
                c.hidden = !(match && matched <= limit);
            });
            $('czPbNoRes').hidden = matched > 0;
            $('czPbMore').hidden = matched <= limit;
            $('czPbMoreN').textContent = String(matched);
            const active = $$('#czPbChips .tz-chip').find((x) => x.dataset.pbCat === cat);
            $('czPbGridTitle').textContent = cat === '' ? 'Khung mẫu hệ thống (' + cards().filter((c) => c.dataset.mine !== '1').length + ' khung)' : chipLabel(active) + ' (' + matched + ' khung)';
        };
        $('czPbChips').addEventListener('click', (e) => {
            const chip = e.target.closest('.tz-chip');
            if (!chip) return;
            cat = chip.dataset.pbCat || '';
            $$('#czPbChips .tz-chip').forEach((c) => c.classList.toggle('active', c === chip));
            apply();
        });
        search?.addEventListener('input', apply);
        $('czPbMore').addEventListener('click', () => { expanded = true; apply(); });

        // ---- Khung của tôi + thư mục tự tạo
        const folderKey = () => 'czPbFolders:' + (state ? state.username.toLowerCase() : '');
        const localFolders = () => { try { return JSON.parse(localStorage.getItem(folderKey()) || '[]').filter((x) => typeof x === 'string'); } catch { return []; } };
        const saveFolders = (arr) => { try { localStorage.setItem(folderKey(), JSON.stringify(arr.slice(0, 30))); } catch { /* bỏ qua */ } };
        const myFolders = () => {
            const set = [];
            ((state && state.photobooth && state.photobooth.mine) || []).forEach((m) => { if (m.folder && m.folder !== 'Khung của tôi' && !set.includes(m.folder)) set.push(m.folder); });
            localFolders().forEach((f) => { if (!set.includes(f)) set.push(f); });
            return set;
        };
        const renderMine = () => {
            cards().filter((c) => c.dataset.mine === '1').forEach((c) => c.remove());
            const mine = (state && state.photobooth && state.photobooth.mine) || [];
            mine.slice().reverse().forEach((m) => {
                const d = document.createElement('div');
                d.className = 'pb-card is-mine';
                d.dataset.pbId = m.id;
                d.dataset.pbRaw = JSON.stringify(m.raw ?? m.id);
                d.dataset.pbName = m.name;
                d.dataset.pbImg = m.img || '';
                d.dataset.pbSlots = String(m.slots || 0);
                d.dataset.pbFolder = m.folder || 'Khung của tôi';
                d.dataset.mine = '1';
                d.innerHTML = '<button type="button" class="pb-card-main" aria-label="Xem thử ' + esc(m.name) + '"><span class="pb-thumb">'
                    + (m.img ? '<img src="' + esc(m.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="pb-strip" aria-hidden="true"><i></i><i></i><i></i></span>')
                    + '<em class="pb-mine-tag">⭐ Của tôi</em>' + (m.slots ? '<em class="pb-slot">' + m.slots + ' ô</em>' : '') + '</span><b class="pb-card-name">' + esc(m.name) + '</b></button>'
                    + (editable ? '<button type="button" class="pb-check" aria-pressed="false" aria-label="Bật khung ' + esc(m.name) + ' trong camera">✓</button>' : '');
                grid.prepend(d);
            });
            $('czPbMineChip').hidden = mine.length === 0;
            $('czPbMineN').textContent = String(mine.length);
            $('czPbFolderChips').innerHTML = myFolders().map((f) => {
                const n = mine.filter((m) => m.folder === f).length;
                return '<button type="button" class="tz-chip tz-chip-mine" data-pb-cat="__f:' + esc(f) + '">📁 ' + esc(f) + ' <i>' + n + '</i></button>';
            }).join('');
            $$('#czPbChips .tz-chip').forEach((c) => c.classList.toggle('active', c.dataset.pbCat === cat));
            if (cat !== '' && !$$('#czPbChips .tz-chip').some((c) => c.dataset.pbCat === cat)) cat = '';
            $('czPbAllN').textContent = String(cards().length);
        };

        // ---- lưu / mặc định / chọn tất cả
        $('czPbAll')?.addEventListener('click', () => {
            const all = cards().every(isOn);
            cards().forEach((c) => setOn(c, !all));
            count();
            syncToggle();
        });
        $('czPbSave')?.addEventListener('click', async (e) => {
            const items = [];
            cards().forEach((c) => {
                if (!isOn(c)) return;
                try { items.push(JSON.parse(c.dataset.pbRaw)); } catch { items.push(c.dataset.pbId); }
            });
            if (items.length === 0) return toast('Bật ít nhất 1 khung, hoặc bấm "Dùng mặc định".', true);
            const bz4 = busy(e.currentTarget, true, 'Đang lưu...');
            const r = await call('/photobooth', { items });
            busy(bz4, false);
            if (!r.ok) return toast(r.data.error || 'Không lưu được Photobooth.', true);
            savedKey = key();
            count();
            toast(r.data.message || 'Đã lưu Photobooth!');
        });
        $('czPbReset')?.addEventListener('click', async (e) => {
            if (!confirm('Dùng lại toàn bộ khung Photobooth mặc định?')) return;
            const bz5 = busy(e.currentTarget, true, 'Đang đặt lại...');
            const r = await call('/photobooth', { action: 'reset' });
            busy(bz5, false);
            if (!r.ok) return toast(r.data.error || 'Không đặt lại được.', true);
            cards().forEach((c) => setOn(c, true));
            savedKey = key();
            count();
            syncToggle();
            toast(r.data.message || 'Đã dùng mặc định.');
        });

        // ---- tải khung Photobooth riêng
        const up = $('czPbUpModal');
        let upFile = null;
        let upUrl = '';
        const folderSel = $('czPbFolder');
        const fillFolders = (pick) => {
            if (!folderSel) return;
            const own = ['Khung của tôi'].concat(myFolders());
            const sys = Object.entries(D.pbCats || {});
            folderSel.innerHTML = '<optgroup label="Thư mục của bạn">' + own.map((f) => '<option value="own:' + esc(f) + '">' + (f === 'Khung của tôi' ? '⭐ ' : '📁 ') + esc(f) + '</option>').join('') + '</optgroup>'
                + (sys.length ? '<optgroup label="Thư mục có sẵn của hệ thống">' + sys.map(([k, n]) => '<option value="sys:' + esc(k) + '">' + esc(n) + '</option>').join('') + '</optgroup>' : '');
            folderSel.value = 'own:' + (pick || 'Khung của tôi');
            if (!folderSel.value) folderSel.value = 'own:Khung của tôi';
            folderSel.hidden = false;
            $('czPbFolderNew').hidden = true;
            $('czPbFolderNew').value = '';
        };
        const resetDrop = () => {
            upFile = null;
            if (upUrl) URL.revokeObjectURL(upUrl);
            upUrl = '';
            $('czPbDropEmpty').hidden = false;
            $('czPbDropPrev').hidden = true;
        };
        const openUp = (folder) => {
            if (!up) return;
            if (!state) return focusConnect('Nhập username trước, khung tải lên sẽ thêm vào Locket của bạn.');
            resetDrop();
            $('czPbName').value = '';
            $('czPbUpErr').hidden = true;
            fillFolders(folder);
            const auto = up.querySelector('input[name="czPbLayout"][value="auto"]');
            if (auto) auto.checked = true;
            up.hidden = false;
            document.body.classList.add('cz-modal-open');
        };
        const closeUp = () => {
            if (!up) return;
            up.hidden = true;
            document.body.classList.remove('cz-modal-open');
            resetDrop();
        };
        $('czPbUploadBtn')?.addEventListener('click', () => openUp());
        $('czPbNewFolder')?.addEventListener('click', () => {
            if (!state) return focusConnect('Nhập username trước để tạo thư mục khung riêng.');
            const name = (prompt('Tên thư mục mới (vd: Kỷ niệm, Crush, Giáng Sinh):', '') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
            if (!name) return;
            const list = localFolders();
            if (!list.includes(name) && name !== 'Khung của tôi') { list.push(name); saveFolders(list); }
            renderMine();
            apply();
            toast('Đã tạo thư mục "' + name + '". Giờ tải khung vào thư mục này nhé!');
            openUp(name);
        });
        if (up) {
            $$('[data-cz-close]', up).forEach((b) => b.addEventListener('click', closeUp));
            up.addEventListener('click', (e) => { if (e.target === up) closeUp(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !up.hidden) closeUp(); });
            $('czPbFolderNewBtn').addEventListener('click', () => {
                const inp = $('czPbFolderNew');
                const show = inp.hidden;
                inp.hidden = !show;
                folderSel.hidden = show;
                $('czPbFolderNewBtn').textContent = show ? '← Chọn thư mục có sẵn' : '+ Tạo tên thư mục mới';
                if (show) inp.focus();
            });
            $('czPbFile').addEventListener('change', async (e) => {
                const raw = e.currentTarget.files && e.currentTarget.files[0];
                e.currentTarget.value = '';
                if (!raw) return;
                if (!/^image\/(png|jpeg|webp)$/.test(raw.type)) return toast('Chỉ nhận ảnh PNG, JPG hoặc WebP.', true);
                if (raw.size > 10e6) return toast('Ảnh tối đa 10MB.', true);
                const file = await shrink(raw);
                if (file.size > Math.min(D.uploadLimit || 1e9, 10e6)) return toast('Ảnh vẫn quá lớn sau khi nén. Hãy dùng ảnh nhỏ hơn.', true);
                resetDrop();
                upFile = file;
                upUrl = URL.createObjectURL(file);
                $('czPbDropImg').src = upUrl;
                $('czPbDropEmpty').hidden = true;
                $('czPbDropPrev').hidden = false;
                if (!$('czPbName').value.trim()) $('czPbName').value = raw.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60);
                sampleUi.paint();
            });
            $('czPbUpOk').addEventListener('click', async (e) => {
                const err = (m) => { $('czPbUpErr').textContent = m; $('czPbUpErr').hidden = false; };
                $('czPbUpErr').hidden = true;
                if (!upFile) return err('Chọn file ảnh khung (PNG) trước nhé.');
                const name = $('czPbName').value.trim();
                if (name.length < 2) return err('Đặt tên cho khung (ít nhất 2 ký tự).');
                let folder = 'Khung của tôi';
                let category = '';
                if (!$('czPbFolderNew').hidden) {
                    folder = $('czPbFolderNew').value.trim().replace(/\s+/g, ' ').slice(0, 60);
                    if (!folder) return err('Nhập tên thư mục mới, hoặc chọn thư mục có sẵn.');
                    const list = localFolders();
                    if (!list.includes(folder) && folder !== 'Khung của tôi') { list.push(folder); saveFolders(list); }
                } else {
                    const v = folderSel.value || 'own:Khung của tôi';
                    if (v.startsWith('sys:')) { category = v.slice(4); folder = (D.pbCats || {})[category] || category; } else folder = v.slice(4);
                }
                const layout = (up.querySelector('input[name="czPbLayout"]:checked') || {}).value || 'auto';
                const before = new Set(cards().filter(isOn).map((c) => c.dataset.pbId));
                const fd = new FormData();
                fd.append('file', upFile);
                fd.append('name', name);
                fd.append('folder', folder);
                fd.append('category', category);
                fd.append('layout', layout);
                const bz6 = busy(e.currentTarget, true, 'Đang tải lên...');
                const r = await call('/photobooth-upload', fd, true);
                busy(bz6, false);
                if (!r.ok) return err(r.data.error || 'Tải khung thất bại.');
                const wasDirty = ui.dirty;
                if (r.data.state) state = r.data.state;
                renderMine();
                // giữ nguyên các lựa chọn đang có, bật thêm khung vừa tải
                const newIds = new Set((r.data.ids || []).map(String));
                if (wasDirty) cards().forEach((c) => setOn(c, before.has(c.dataset.pbId) || newIds.has(c.dataset.pbId)));
                else ui.onState();
                closeUp();
                cat = '__mine';
                $$('#czPbChips .tz-chip').forEach((c) => c.classList.toggle('active', c.dataset.pbCat === cat));
                apply();
                const fresh = cards().find((c) => newIds.has(c.dataset.pbId));
                if (fresh) preview(fresh, false);
                $('czPbMock')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                toast(r.data.message || 'Đã tải khung!');
            });
        }

        ui.onState = () => {
            renderMine();
            grid.classList.toggle('is-live', !!state && editable);
            const sel = state && state.photobooth ? state.photobooth : null;
            const set = new Set((sel && sel.selected) || []);
            const all = !sel || !sel.hasConfig || set.size === 0;
            cards().forEach((c) => setOn(c, !!state && (all || set.has(c.dataset.pbId))));
            savedKey = key();
            if (state && sel && sel.canUpload === false) {
                $('czPbUploadBtn')?.setAttribute('hidden', '');
                $('czPbNewFolder')?.setAttribute('hidden', '');
            }
            if (!previewCard || !previewCard.isConnected) previewCard = cards().find((c) => !c.hidden) || cards()[0] || null;
            if (previewCard) preview(previewCard, false);
            apply();
            count();
        };
        apply();
        const firstCard = grid.querySelector('.pb-card.is-preview') || cards()[0];
        if (firstCard) { previewCard = firstCard; renderStage(firstCard); }
        return ui;
    })();

    // =============================================================== KHỞI ĐỘNG
    showTab((location.hash || '').replace('#', ''));
    applyConnectedUi();
    if (D.user) {
        userInput.value = D.user;
        connect(D.user, true);
    }
})();
