/**
 * [INPUT]: 图鉴条目提供固定图标编号。
 * [OUTPUT]: 原创装备、地点和材料的内联像素图。
 * [POS]: 只接受本表路径。页面无须从外站获取道具图。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const shapes:Record<string,string[]> = {
  sword:['#fd8056','M4 17h3v3H4v2H1v-3h2v-2h1M3 12h3v2h2v2h2v2h2v3H9v-2H7v-2H5v-2H3Z','M7 13h2v-2h2V9h2V7h2V5h2V3h5v5h-2v2h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-1H7Z','M9 13h2v-2h2V9h2V7h2V5h3v2h-2v2h-2v2h-2v2h-2v2H9Z'],
  ore:['#ff713f','M1 13h2V9h4V5h4V3h4v3h4v4h2v4h2v5h-4v2H4v-2H1Z','M3 14h2v-4h4v7H3zm6-6h2V5h4v6H9zm4 5h4v-2h2v6h-6z','M5 11h3v2H5zm6-5h3v2h-3zm3 8h3v2h-3z'],
  helm:['#ab9cfc','M3 3h2v3h3V4h8v2h3V3h2v9h-2v7h-3v2h-3v-7h-2v7H8v-2H5v-7H3Z','M4 7h3v2h3V6h4v3h3V7h3v4h-6v2h-4v-2H4ZM6 15h2v3H6zm10 0h2v3h-2z','M11 6h2v4h-2zM5 11h5v2H5zm9 0h5v2h-5z'],
  leaf:['#44cf9b','M2 20h3v-4H3v-6h2v2h3v4h2V8h3V5h4V3h5v6h-2v4h-4v3h-4v2H8v2H6v2H2Z','M9 14v-4h3V7h4V5h4v3h-4v3h-3v3zm4 4h4v-2h4v3h-4v2h-4z','M10 14h2v-2h2v-2h3V8h2v2h-2v2h-2v2h-2v2h-3Z'],
  shard:['#b090ff','M5 8h2V6h2V4h2V2h3v3h2v2h2v3h1v7h-2v2h-3v3h-4v-2H8v-2H5Z','M7 9h3V6h2V4h1v9h-2v6H9v-3H7Zm7 5h3v3h-3z','M9 8h2V6h2v3h-2v4H9zM2 4h3v2H2zm17 1h3v2h-3z'],
  flask:['#ff7194','M8 2h8v4h-1v4h3v2h2v3h1v4h-2v2H5v-2H3v-5h2v-3h3V9h1V6H8Z','M5 14h4v-2h3v2h6v2h1v2H5zM9 3h6v2H9z','M10 6h2v4h-2zm-3 8h2v3H7z'],
  mine:['#63c9da','M1 18h2v-5h2V8h3V5h8v3h3v5h2v4h2v4H1Z','M5 17v-5h3V8h6v2h2v3h-5v2H9v3H5Z','M8 9h4v2H8zM4 14h3v2H4zm14 1h2v2h-2z'],
  castle:['#eaa861','M2 8h3v3h3V6h2V4h2V1h2v4h2v6h3V8h3v13H2Z','M4 11h2v8H4zm6-4h4v5h-4zm8 5h2v7h-2z','M11 15h2v5h-2zm0-7h2v2h-2z'],
  key:['#eac464','M12 3h8v2h2v7h-3v2h-5v-1h-2v3h-2v3H7v3H2v-5h3v-2h3v-3h2V6h2Z','M14 5h5v2h1v4h-6zm-9 12h2v2H5z','M15 6h3v3h-3z'],
  ring:['#80c5ff','M6 6h3V3h6v3h3v3h3v9h-3v3H6v-3H3V9h3Zm2 5v6h8v-6Z','M9 6h6v4H9zM5 11h2v5H5zm12 0h2v5h-2z','M11 5h2v3h-2z'],
  camp:['#ffb451','M1 18h3v-3h2v-3h2V9h2V6h1V2h2v4h2v3h2v3h2v3h2v3h2v3H1Z','M5 17h2v-3h2v-3h2V8h2v5h-2v3H9v3H5z','M12 2h7v3h-7zm0 13h3v5h-3z'],
}
export function relic(key:string) {
  if (!Object.hasOwn(shapes,key)) throw new Error('Unknown game icon: '+key)
  const [color,shade,body,light]=shapes[key]
  return `<span class="relic" style="--gem:${color}" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 24 24" shape-rendering="crispEdges"><path fill-rule="evenodd" fill="currentColor" d="${shade}"/><path fill="#fff" opacity=".32" d="${body}"/><path fill="#fff6cd" d="${light}"/></svg></span>`
}
