(() => {
    'use strict';

    // ---------------------------------------------------------------- Copy link
    const note = document.getElementById('ldf-copy-status');
    document.querySelectorAll('[data-ldf-copy]').forEach((button) => {
        button.addEventListener('click', async () => {
            const value = button.dataset.ldfCopy;
            button.parentElement.querySelector('.ldf-copy-field')?.remove();
            try {
                await navigator.clipboard.writeText(value);
                const original = button.textContent;
                button.textContent = 'Đã sao chép!';
                button.disabled = true;
                if (note) {
                    note.hidden = false;
                    note.textContent = 'Đã sao chép link.';
                }
                setTimeout(() => {
                    button.textContent = original;
                    button.disabled = false;
                }, 1600);
            } catch {
                const field = document.createElement('input');
                field.className = 'ldf-copy-field';
                field.setAttribute('aria-label', 'Chọn và sao chép thủ công');
                field.readOnly = true;
                field.value = value;
                button.after(field);
                field.focus();
                field.select();
            }
        });
    });


    // ------------------------------------------- Bảng "Treo link": chỉ mở khi bấm nút
    const modal = document.getElementById('treo-link');
    let lastFocus = null;
    const openModal = () => {
        if (!modal) return;
        lastFocus = document.activeElement;
        modal.classList.add('is-open');
        modal.removeAttribute('aria-hidden');
        document.body.classList.add('ldf-lock');
        setTimeout(() => document.getElementById('ldfLink')?.focus(), 60);
    };
    const closeModal = () => {
        if (!modal) return;
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('ldf-lock');
        if (location.hash === '#treo-link') history.replaceState(null, '', location.pathname + location.search);
        lastFocus?.focus?.();
    };
    document.querySelectorAll('[data-ldf-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openModal(); }));
    modal?.querySelectorAll('[data-ldf-close]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); closeModal(); }));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal?.classList.contains('is-open')) closeModal();
        if (e.key === 'Tab' && modal?.classList.contains('is-open')) {
            const f = [...modal.querySelectorAll('a[href],button:not([disabled]),input:not([type=hidden]),select')].filter((el) => el.offsetParent !== null);
            if (!f.length) return;
            if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
            else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
    });
    if (modal?.classList.contains('is-open') || location.hash === '#treo-link') openModal();

    // ------------------------------------------- Dán link -> tự hiện tên & username
    const input = document.getElementById('ldfLink');
    const box = document.getElementById('ldfPreview');
    const err = document.getElementById('ldfPreviewErr');
    const form = document.getElementById('ldfForm');
    const submit = document.getElementById('ldfSubmit');
    if (!input || !box || !err || !form || !window.__LDF_PREVIEW__) return;

    const LOCKET = /^(https?:\/\/)?(www\.)?locket\.(cam|camera|com)\/\S+/i;
    let timer = 0;
    let lastValue = '';
    let seq = 0;

    const showError = (msg) => {
        box.hidden = true;
        err.textContent = msg;
        err.hidden = false;
    };

    const check = async () => {
        const value = input.value.trim();
        if (value === lastValue) return;
        lastValue = value;
        err.hidden = true;
        if (value === '') {
            box.hidden = true;
            return;
        }
        if (!LOCKET.test(value)) {
            showError('Chỉ nhận link Locket (vd: tenban). Link khác không gửi được.');
            return;
        }
        const mine = ++seq;
        box.hidden = false;
        box.classList.add('is-loading');
        document.getElementById('ldfPreviewName').textContent = 'Đang tìm tài khoản…';
        document.getElementById('ldfPreviewUser').textContent = '';
        document.getElementById('ldfPreviewAva').replaceChildren();
        try {
            const res = await fetch(window.__LDF_PREVIEW__, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ link: value }),
            });
            const data = await res.json().catch(() => ({}));
            if (mine !== seq) return;
            box.classList.remove('is-loading');
            if (!res.ok || !data.success) {
                showError(data.error || 'Không đọc được link này.');
                return;
            }
            const p = data.profile || {};
            document.getElementById('ldfPreviewName').textContent = p.display_name || p.username || '';
            document.getElementById('ldfPreviewUser').textContent = p.username ? '@' + p.username : '';
            const ava = document.getElementById('ldfPreviewAva');
            ava.textContent = (p.display_name || p.username || '?').slice(0, 1).toUpperCase();
            if (p.avatar && /^https:\/\//.test(p.avatar)) {
                const img = document.createElement('img');
                img.src = p.avatar;
                img.alt = '';
                img.referrerPolicy = 'no-referrer';
                img.onerror = () => img.remove();
                ava.append(img);
            }
        } catch {
            if (mine !== seq) return;
            box.classList.remove('is-loading');
            showError('Lỗi kết nối. Bạn vẫn có thể bấm Đăng, hệ thống sẽ kiểm tra lại link.');
        }
    };

    const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(check, 550);
    };
    input.addEventListener('input', schedule);
    input.addEventListener('paste', () => setTimeout(check, 30));
    input.addEventListener('blur', check);
    if (input.value.trim() !== '') check();
    form.addEventListener('change', (ev) => {
        ev.target.closest('.is-bad')?.classList.remove('is-bad');
        const fe = document.getElementById('ldfFormErr');
        if (fe) fe.hidden = true;
    });

    form.addEventListener('submit', (e) => {
        const value = input.value.trim();
        if (!LOCKET.test(value)) {
            e.preventDefault();
            lastValue = '';
            check();
            input.focus();
            return;
        }
        const formErr = document.getElementById('ldfFormErr');
        const fail = (msg, el) => {
            e.preventDefault();
            if (formErr) { formErr.textContent = msg; formErr.hidden = false; }
            el?.focus();
            el?.closest('.ldf-seg, .ldf-field')?.classList.add('is-bad');
        };
        if (formErr) formErr.hidden = true;
        const gender = form.querySelector('input[name="gender"]:checked');
        if (!gender) return fail('Vui lòng chọn giới tính.', form.querySelector('input[name="gender"]'));
        const province = form.querySelector('select[name="province"]');
        if (province && province.value === '') return fail('Vui lòng chọn tỉnh/thành.', province);
        const consent = form.querySelector('input[name="consent"]');
        if (consent && !consent.checked) return fail('Hãy tích xác nhận đây là link Locket của bạn.', consent);
        if (submit) {
            submit.disabled = true;
            submit.textContent = 'Đang đăng…';
        }
    });
})();
