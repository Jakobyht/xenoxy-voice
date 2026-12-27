// Convert the native microphone rate to 24 kHz PCM. No local monitoring.
class MicInput extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Int16Array(960)
    this.used = 0
    this.step=sampleRate/24000
    this.left=this.step
    this.sum=0
  }
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (samples)
      for (const sample of samples) {
        let duration=1
        while(duration>1e-8){
          const take=Math.min(duration,this.left)
          this.sum+=take*sample;duration-=take;this.left-=take
          if(this.left>1e-8)continue
          this.buffer[this.used++]=Math.round(Math.max(-1,Math.min(1,this.sum/this.step))*32767)
          this.sum=0;this.left=this.step
        if (this.used === 960) {
          this.port.postMessage(this.buffer.buffer, [this.buffer.buffer])
          this.buffer = new Int16Array(960)
          this.used = 0
        }
        }
      }
    return true
  }
}
registerProcessor('xenoxy-input', MicInput)
