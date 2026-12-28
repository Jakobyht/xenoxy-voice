// A side tap only. No PCM leaves this processor and its output is silent.
class SpeechLevels extends AudioWorkletProcessor {
  n=0
  energy=0
  process(inputs){
    const channel=inputs[0]?.[0]
    if(!channel)return true
    for(let i=0;i<channel.length;i++){
      this.energy+=channel[i]*channel[i]
      if(++this.n===Math.round(sampleRate/50)){
        this.port.postMessage([currentTime+(i+1)/sampleRate,Math.sqrt(this.energy/this.n)])
        this.n=0
        this.energy=0
      }
    }
    return true
  }
}
registerProcessor('speech-levels',SpeechLevels)
