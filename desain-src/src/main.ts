import { createApp } from "vue"
import { createPinia } from "pinia"
import App from "./App.vue"
import router from './router'; 
import { setupI18n } from '@/plugins/i18n'

import "@/extension/index"
import 'element-plus/dist/index.css'
import "@icon-park/vue-next/styles/index.css"
import "@/assets/style/global.scss"
import "@/assets/style/font.scss"
import "@/assets/style/element-plus.scss"
import "@/assets/style/tailwindcss.scss"

import SvgIcon from "@/icons"
import Icon from "@/plugins/icon"
import Component from "@/plugins/component"
import Directive from "@/plugins/directive"

import "virtual:svg-icons-register"
import { FONT_OLELAA } from "@/configs/olelaa"
import useCanvas from "@/views/Canvas/useCanvas"
import { pasangSimpanOtomatis } from "@/utils/simpanDesain"

async function start() {
    const app = createApp(App);
    await setupI18n(app)
    app.use(router);
    app.use(createPinia());
    pasangSimpanOtomatis();
    app.use(Icon);
    app.use(SvgIcon);
    app.use(Component);
    app.use(Directive);
    app.mount("#app");
    // Font Olelaa dimuat di awal supaya teks di kanvas langsung tampil dengan font yang benar
    Promise.all(FONT_OLELAA.map((f) => document.fonts.load(`40px "${f.value}"`).catch(() => null)))
        .then(() => { try { const [canvas] = useCanvas(); canvas?.requestRenderAll?.() } catch { /* kanvas belum siap */ } })
}

start()
