import {landscape} from './landscape.js'
const draw=()=>landscape(document.querySelector('canvas'))
draw()
addEventListener('resize',draw)
