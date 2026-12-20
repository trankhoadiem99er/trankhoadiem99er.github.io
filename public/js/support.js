/* Nút hỗ trợ capybara: bấm để mở / đóng 2 lựa chọn (Nhóm Zalo, Admin) */
(() => {
    'use strict';
    const fab = document.getElementById('spFab');
    const menu = document.getElementById('spMenu');
    if (!fab || !menu) return;
    const set = (open) => {
        menu.hidden = !open;
        fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    fab.addEventListener('click', (e) => {
        e.stopPropagation();
        set(menu.hidden);
    });
    document.addEventListener('click', (e) => {
        if (!menu.hidden && !menu.contains(e.target) && !fab.contains(e.target)) set(false);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.hidden) {
            set(false);
            fab.focus();
        }
    });
    menu.addEventListener('click', (e) => {
        if (e.target.closest('a')) set(false);
    });
})();
