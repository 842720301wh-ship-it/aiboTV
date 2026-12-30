import {execFileSync} from 'node:child_process'
// A long, seekable H.264 clip so first playback and full transfer are distinguishable.
execFileSync(process.env.FFMPEG || 'ffmpeg', [
  '-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=24',
  '-t','240','-an','-c:v','libx264','-preset','ultrafast','-g','24','-crf','15',
  '-movflags','+faststart', process.argv[2],
], {windowsHide:true})
