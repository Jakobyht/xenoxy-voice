import {PhoneStream} from './stream.js'
// Browser voice adapter. Input and output never enter browser storage.
export class VoiceTrial {
  constructor({ render, finish, observe }) {
    this.observe=observe
    this.render = render
    this.finish = finish
    this.state = {
      status: 'Requesting microphone access',
      mic: false,
      paused: false,
      caption: '',
      words: [],
      lookups: [],
      turn: 0,
      remaining: 120,
    }
    this.epoch = 0
    this.nodes = new Set()
    this.render(this.state)
  }
  update(values) {
    if (this.ended) return
    Object.assign(this.state, values)
    this.render(this.state)
  }
  send(value) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(value))
  }
  async start(question, options = {}) {
    if (options.reflection) this.update({ remaining: 480, extended: true })
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode)
        throw Error()
      this.ctx = new AudioContext({latencyHint:'interactive'})
      await this.ctx.resume()
      if (this.ended) return
      if (this.ctx.state !== 'running')
        throw Error()
      await this.ctx.audioWorklet.addModule('/capture.js')
      if (this.ended || !(await this.mic())) return
      if (document.hidden) return this.stop('Page hidden. Trial cancelled.')
      this.update({ status: 'Connecting via OpenRouter' })
      const ws = (this.ws = options.ticket==='device'?new PhoneStream():new WebSocket('wss://' + location.host + '/voice'))
      ws.onopen = () =>
        !this.ended && this.send({
          type: 'approve',
          paidTrial: true,
          shareAudio: true,
          context: question,
          ...options,
        })
      ws.onmessage = (e) => {
        try {
          this.event(JSON.parse(e.data))
        } catch {
          this.stop('Audio playback or protocol failed.')
        }
      }
      ws.onerror = ws.onclose = () =>
        this.stop(
          'Echtzeitverbindung nicht verfügbar.',
        )
      this.watch = setTimeout(() => this.stop('Connection timed out.'), 31000)
    } catch {
      this.stop(
        'Bitte prüfe die Mikrofonfreigabe.',
      )
    }
  }
  async mic() {
    const ticket = ++this.epoch
    const stream = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    if (this.ended || ticket !== this.epoch) {
      stream.getTracks().forEach((t) => t.stop())
      return false
    }
    this.stream = stream
    for (const t of stream.getTracks())
      t.onended = () => this.stop('Microphone disconnected.')
    this.input = this.ctx.createMediaStreamSource(stream)
    this.worklet = new AudioWorkletNode(this.ctx, 'xenoxy-input')
    this.worklet.port.onmessage = (e) => {
      if (
        ticket !== this.epoch ||
        !this.ready ||
        this.ended ||
        this.state.paused ||
        this.ws.readyState !== 1
      )
        return
      if (this.ws.bufferedAmount > 96000)
        return this.stop('Microphone connection stalled.')
      if(this.playing&&this.acceptAudio){
        const samples=new Int16Array(e.data)
        let energy=0
        for(let i=0;i<samples.length;i+=4)energy+=samples[i]*samples[i]
        this.loud=energy/(samples.length/4)>1700**2?(this.loud||0)+1:0
        if(this.loud>=2){this.loud=0;this.interrupt()}
      }else this.loud=0
      this.ws.send(e.data)
    }
    this.input.connect(this.worklet).connect(this.ctx.destination)
    this.update({ mic: true })
    return true
  }
  micOff() {
    this.epoch++
    this.stream?.getTracks().forEach((t) => {
      t.onended = null
      t.stop()
    })
    this.input?.disconnect()
    this.worklet?.disconnect()
    this.worklet?.port.close()
    this.stream = this.input = this.worklet = null
    this.state.mic = false
  }
  pause(remote = false) {
    if (this.ended) return
    if (!this.ready) return this.stop('Setup cancelled.')
    this.micOff()
    this.cut()
    if (!remote) this.send({ type: 'pause' })
    this.update({
      status: 'Paused · Mic off',
      paused: true,
      caption: '',
      ready: true,
    })
  }
  async resume() {
    if (!this.state.paused || this.resuming || this.ended) return
    this.resuming = true
    try {
      await this.ctx.resume()
      if (this.ended || !(await this.mic())) return
      if (document.hidden) return this.pause()
      this.send({ type: 'resume' })
      this.update({ status: 'Listening', paused: false })
    } catch {
      this.stop('Unable to resume microphone.')
    } finally {
      this.resuming = false
    }
  }
  listen(enabled) { this.send({type:'quietMode',enabled}) }
  interrupt() {
    this.cut()
    this.send({ type: 'interrupt' })
    this.update({ status: 'Listening', caption: '' })
  }
  cut() {
    this.acceptAudio = false
    if (this.playing) {
      const p = this.playing
      const elapsed = Math.max(
        0,
        this.ctx.currentTime - (this.ctx.outputLatency || 0) - p.start,
      )
      this.send({
        type: 'played',
        item: p.item,
        cut: true,
        ms: Math.min(p.ms, elapsed * 1000),
      })
    }
    for (const node of this.nodes) {
      node.onended = null
      node.stop()
      node.disconnect()
    }
    this.nodes.clear()
    this.playing = null
  }
  play(e) {
    if (!this.acceptAudio || this.state.paused) return
    const raw = Uint8Array.from(atob(e.pcm), (ch) => ch.charCodeAt(0))
    const samples = new Int16Array(raw.buffer)
    const buffer = this.ctx.createBuffer(1, samples.length, 24000)
    const channel = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768
    const node = this.ctx.createBufferSource()
    node.buffer = buffer
    node.connect(this.ctx.destination)
    const now = this.ctx.currentTime
    const p = (this.playing ??= {
      item: e.item,
      start: now + (this.ws instanceof PhoneStream?0.18:0.035),
      next: now + (this.ws instanceof PhoneStream?0.18:0.035),
      ms: 0,
    })
    const when = Math.max(p.next, now)
    p.start += when - p.next
    p.next = when + buffer.duration
    p.ms += buffer.duration * 1000
    this.nodes.add(node)
    node.onended = () => {
      this.nodes.delete(node)
      node.disconnect()
      if (!this.nodes.size && p.done) this.drained()
    }
    node.start(when)
    if (this.state.status !== 'Xenoxy speaking')
      this.update({ status: 'Xenoxy speaking' })
  }
  drained() {
    if (this.playing)
      this.send({ type: 'played', item: this.playing.item, cut: false })
    this.playing = null
    this.acceptAudio = false
    this.update({ status: 'Listening' })
  }
  event(e) {
    if (this.ended) return
    this.observe(e)
    if (e.type === 'cost') return this.update({ usd: e.usd })
    if (e.type === 'end') return this.stop(e.reason)
    if (e.type === 'paused') return this.pause(true)
    if (e.type === 'cut') return this.cut()
    if (this.state.paused) return
    switch (e.type) {
      case 'ready':
        clearTimeout(this.watch)
        this.ready = true
        const deadline=Date.now()+120000
        this.watch = setInterval(() => {
          const remaining = Math.max(
            0,
            Math.ceil((deadline - Date.now()) / 1000),
          )
          if (!remaining) this.stop('Trial complete.')
          else if (remaining !== this.state.remaining)
            this.update({ remaining })
        }, 250)
        this.update({ ready: true, status: 'Listening' })
        break
      case 'thinking':
        this.acceptAudio = true
        this.update({ turn: e.turn, status: 'Thinking', caption: '' })
        break
      case 'hearing':
        this.update({ status: 'Listening to you', caption: '' })
        break
      case 'processing':
        this.update({ status: 'Checking your words' })
        break
      case 'quietMode':
        this.update({quiet:e.enabled})
        break
      case 'missedReply':
        this.update({status:'Missed reply'})
        break
      case 'quiet':
        this.update({status:'Quiet'})
        break
      case 'listening':
        this.update({ status: 'Listening' })
        break
      case 'lookup':
        this.update({
          lookups: [
            ...this.state.lookups,
            e.name + ' · ' + (e.ids.join(', ') || 'no records'),
          ],
        })
        break
      case 'words':
        this.update({ words: [...this.state.words, e.text] })
        break
      case 'audio':
        this.play(e)
        break
      case 'caption':
        if (this.acceptAudio)
          this.update({ caption: this.state.caption + e.text })
        break
      case 'done':
        if (!this.acceptAudio) return
        if (this.playing) this.playing.done = true
        if (!this.nodes.size) this.drained()
    }
  }
  stop(reason = 'Voice session ended.') {
    if (this.ended) return
    this.ended = true
    this.micOff()
    this.cut()
    clearTimeout(this.watch)
    clearInterval(this.watch)
    this.send({ type: 'end' })
    this.ws?.close()
    this.ctx?.close().catch(() => {})
    this.finish(reason, this.state.words, this.ws !== undefined)
  }
}
