/**
 * [INPUT]: 公开页面的挂载点与本地 Studio。
 * [OUTPUT]: 载入图片工具，不加载保存或分享服务。
 * [POS]: 独立浏览器入口，站主可替换为其他工具。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {createRoot} from 'react-dom/client'
import {Studio} from './Studio.tsx'
createRoot(document.getElementById('root')!).render(<Studio/>)
