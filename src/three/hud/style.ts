/** Look of the interface: dark slate, ivory, stepped corners like the voxels. Sizes follow `--s`. */
export const HUD_CSS = `
.gvh{--s:clamp(11px,1.55vmin,17px);--ink:#12151c;--paper:#f4efe2;--cut:polygon(4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px),0 4px,4px 4px);
position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:10;color:var(--paper);font:600 var(--s)/1.25 "Trebuchet MS",system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.gvh *{box-sizing:border-box}
.gvh-panel{position:absolute;left:calc(env(safe-area-inset-left,0px) + 1.6em);bottom:calc(env(safe-area-inset-bottom,0px) + 1.6em);width:min(24em,46vw);display:grid;gap:.35em}
.gvh.touch .gvh-panel{bottom:auto;top:calc(env(safe-area-inset-top,0px) + .9em);left:calc(env(safe-area-inset-left,0px) + 1em);width:min(20em,42vw)}
.gvh-row{display:grid;grid-template-columns:1fr auto;align-items:center;gap:.5em}
.gvh-num{min-width:3.4em;text-align:right;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px #000}
.gvh-bar{position:relative;height:.7em;background:rgba(18,21,28,.72);clip-path:var(--cut);overflow:hidden}
.gvh-bar.big{height:1.35em}
.gvh.touch.riding .gvh-gun{top:calc(env(safe-area-inset-top,0px) + 11.8em)}
.gvh-steed{margin-top:.35em;display:grid;gap:.2em;width:78%}.gvh-steed[hidden]{display:none}.gvh-steed .name{font-size:.85em;opacity:.95}
.gvh-bar i{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(var(--v,1));background:var(--c)}
.gvh-bar i.late{background:#f4efe2;opacity:.75}
.gvh-bar::after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),rgba(18,21,28,.5) calc(10% - 2px) 10%)}
.gvh-bar.blocks::after{background:repeating-linear-gradient(90deg,transparent 0 calc(100%/var(--n) - 3px),#12151c calc(100%/var(--n) - 3px) calc(100%/var(--n)))}.gvh-bar i.top{opacity:.34}
.gvh-press{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 3.6em);width:14em;margin-left:-7em;text-align:center;display:grid;gap:.15em}.gvh-press .name{font-size:.8em;text-shadow:0 1px 2px #000,0 0 3px #000}.gvh-press .gvh-bar{height:.5em}.gvh-press.full{color:#ffb08a}.gvh-press.full .gvh-bar i{background:#ff8a5a}
.gvh-dim{position:absolute;inset:0;opacity:0;transition:opacity .15s;box-shadow:inset 0 0 22vmin 5vmin rgba(26,28,34,.85)}
.gvh-ally{position:relative}.gvh-ally .talk{position:absolute;left:50%;bottom:calc(100% + .35em);transform:translateX(-50%);white-space:nowrap;padding:.2em .65em;background:#f4efe2;color:#1b1a16;clip-path:var(--cut);font-size:.92em;font-weight:700}
.gvh.touch .gvh-press{bottom:auto;top:calc(env(safe-area-inset-top,0px) + 4.6em);left:62%;width:11em;margin-left:-5.5em}
.gvh-bar.low i:last-of-type{animation:gvh-blink .7s steps(2) infinite}
.gvh-spells{position:absolute;right:calc(env(safe-area-inset-right,0px) + 1.6em);bottom:calc(env(safe-area-inset-bottom,0px) + 1.6em);display:flex;gap:.6em}
.gvh.touch .gvh-spells{display:none}
.gvh-spell{position:relative;width:4.6em;height:5.4em;padding:.35em;background:rgba(18,21,28,.74);clip-path:var(--cut);display:grid;justify-items:center;align-content:space-between;border-bottom:.3em solid var(--c)}
.gvh-spell svg{width:2em;height:2em;color:var(--c)}
.gvh-spell small{font-size:.72em;opacity:.9}.gvh-spell b{position:absolute;left:.4em;top:.25em;font-size:.8em}
.gvh-spell u{position:absolute;right:.4em;top:.25em;font-size:.75em;text-decoration:none;color:#9fd0ff}
.gvh-spell::after{content:'';position:absolute;inset:auto 0 0 0;height:calc(var(--cd,0)*100%);background:rgba(8,10,14,.78)}
.gvh-spell.poor{filter:grayscale(.9) brightness(.7)}
.gvh-tip{position:absolute;right:calc(env(safe-area-inset-right,0px) + 1.6em);bottom:calc(env(safe-area-inset-bottom,0px) + 10.6em);font-size:.8em;opacity:.85;text-shadow:0 1px 2px #000}.gvh.touch .gvh-tip{display:none}
.gvh-at{position:absolute;left:0;top:0;will-change:transform}
.gvh-foe{width:7em;margin-left:-3.5em;text-align:center}
.gvh-foe .gvh-bar{height:.5em;margin-top:.15em}.gvh-foe .gvh-bar.guard{height:.3em;width:84%;margin-left:8%}
.gvh-foe.steed .gvh-bar{width:64%;margin-left:18%;opacity:.85;height:.36em}.gvh-foe.steed .gvh-bar.guard,.gvh-foe.steed .after{display:none}
.gvh-foe .name{font-size:.78em;text-shadow:0 1px 2px #000,0 0 3px #000}
.gvh-foe .after{font-size:.74em;line-height:1.1;height:1.1em;color:#bfe3ff;text-shadow:0 1px 2px #000,0 0 3px #000}.gvh-foe .after.me{color:#ff8a6a;font-size:.86em}
.gvh-tactic{width:max-content;margin-bottom:.5em;padding:.2em .7em;background:rgba(12,62,102,.88);clip-path:var(--cut);color:#e4f5ff;font-size:.9em}.gvh-foe .after.chosen{color:#7fd2ff;font-size:.86em}.gvh-wheel .using{box-shadow:inset 0 -.25em #3fb8ff}.gvh.touch .gvh-tactic{position:absolute;top:8.4em;left:15em;margin:0}.gvh.touch.riding .gvh-tactic{top:11.4em}
.gvh-union{display:grid;grid-template-columns:2.9em 1fr;gap:.55em;align-items:center;margin-bottom:.6em}.gvh-union .key{justify-self:center;min-width:1.7em;padding:.1em .3em;line-height:1.4;background:rgba(18,21,28,.78);color:#ffd24a;font-size:.85em;text-align:center}.gvh-union.ready .key{background:#ffd24a;color:#1b1a12}.gvh-union .what{font-size:.82em;text-shadow:0 1px 2px #000,0 0 3px #000}.gvh-union .gvh-bar{--c:#c99a2e;height:.55em}.gvh-union.ready .gvh-bar{--c:#ffd24a}.gvh-union.ready .what{color:#ffd24a}.gvh.touch .gvh-union{display:none}
.gvh-party{display:grid;gap:.45em;margin-bottom:.5em}
.gvh-party .ally{display:grid;grid-template-columns:auto 1fr;gap:.55em;align-items:center}
.gvh-party .card{position:relative;width:2.9em;height:2.6em;background:rgba(18,21,28,.78);clip-path:var(--cut);display:grid;place-items:center;border-bottom:.2em solid #5a6470;overflow:hidden}
.gvh-party .card.ready{border-color:#7ee08a}.gvh-party .card.busy{border-color:#ffd24a}
.gvh-party .card::after,.gvh-own::after{content:'';position:absolute;inset:auto 0 0 0;height:calc(var(--cd,0)*100%);background:rgba(8,10,14,.74)}
.gvh-party .icon{font-size:1.3em;line-height:1}.gvh-party .key{position:absolute;left:.3em;top:.1em;font-size:.72em;color:#ffd24a;z-index:1}
.gvh-party .top{display:flex;justify-content:space-between;gap:.6em;font-size:.82em;text-shadow:0 1px 2px #000,0 0 3px #000;white-space:nowrap}.gvh-party .ability{opacity:.85;overflow:hidden;text-overflow:ellipsis}
.gvh-party .gvh-bar{--c:#3fb8ff}.gvh-party .weak .gvh-bar{--c:#ff8a5a}.gvh-party .fallen{color:#ff8a6a}.gvh-party .fallen .icon{opacity:.4}
.gvh-ally{width:6em;margin-left:-3em;text-align:center}.gvh-ally .name{display:inline-block;padding:.1em .5em;background:rgba(12,62,102,.82);clip-path:var(--cut);font-size:.8em;color:#e4f5ff;text-shadow:0 1px 2px #000,0 0 3px #000}.gvh-ally .gvh-bar{--c:#3fb8ff;height:.35em}
.gvh-at.fallen .name{font-size:1.05em;color:#fff;background:rgba(150,38,24,.9)}.gvh-at.whole .gvh-bar{visibility:hidden}.gvh-at.fallen .gvh-bar{display:none}
.gvh-own{--c:#7ee08a;margin-right:.6em;width:5.6em;text-align:center}.gvh-own .icon{font-size:1.9em;line-height:1;margin-top:.35em;color:var(--c)}.gvh-own small{line-height:1.05}
.gvh-slow{position:absolute;inset:0;opacity:0;box-shadow:inset 0 0 26vmin 4vmin rgba(40,70,120,.62);background:rgba(20,34,60,.16)}
.gvh-time{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 1.6em);width:14em;margin-left:-7em;height:.6em;--c:#8fc4ff}.gvh.touch .gvh-time{bottom:auto;top:calc(env(safe-area-inset-top,0px) + .9em)}
@media (orientation:portrait){.gvh.touch .gvh-press{top:calc(env(safe-area-inset-top,0px) + 6em)}.gvh.touch .gvh-time{left:74%;width:8em;margin-left:-4em;top:calc(env(safe-area-inset-top,0px) + 6em)}}
.gvh-wheel{position:absolute;left:50%;top:47%;z-index:3}.gvh:has(.gvh-wheel:not([hidden])) :is(.gvh-prompt,.gvh-tip,.gvh-lock,.gvh-aim){visibility:hidden}.gvh-wheel .pick{position:absolute;width:9.4em;margin-left:-4.7em;height:6.6em;margin-top:-3.3em;padding:.5em .6em;display:grid;justify-items:center;align-content:center;gap:.1em;text-align:center;background:rgba(18,21,28,.84);clip-path:var(--cut)}
.gvh.touch .gvh-wheel.many{font-size:.8em;top:38%}@media (orientation:portrait){.gvh.touch .gvh-wheel.many{font-size:.84em;top:47%}}
.gvh-wheel .icon{font-size:1.7em;line-height:1.1;color:#7ee08a}.gvh-wheel .key{position:absolute;left:.5em;top:.2em;font-size:.85em;color:#ffd24a}.gvh-wheel .what{font-size:.75em;opacity:.85}.gvh-wheel .gvh-bar{--c:#7ee08a;width:100%;height:.5em}
.gvh-wheel .now{opacity:.72}.gvh-wheel .fallen{filter:grayscale(1);opacity:.55}.gvh-wheel .marked{opacity:1;background:#ffd24a;color:#1b1a12}.gvh-wheel .marked :is(.icon,.key){color:#1b1a12}.gvh.touch .gvh-wheel .key{display:none}
.gvh-down{position:absolute;left:50%;top:38%;transform:translateX(-50%);width:20em;max-width:80vw;text-align:center;padding:.8em 1em;background:rgba(18,21,28,.8);clip-path:var(--cut)}.gvh-down .title{font-size:1.5em;color:#ff8a6a}.gvh-down .gvh-charge{margin-top:.5em}.gvh-down .gvh-charge i,.gvh-charge[data-kind=help] i{background:#7ee08a}
.gvh.touch .gvh-party{position:absolute;top:8.4em;left:0;width:13em;gap:.25em;margin:0}.gvh.touch .gvh-party .card{display:none}.gvh.touch .gvh-party .ally{grid-template-columns:1fr}.gvh.touch .gvh-party .gvh-bar{height:.45em}
.gvh.touch:has(.gvh-party .ally) .gvh-gun{top:calc(env(safe-area-inset-top,0px) + 15.4em)}.gvh.touch.riding .gvh-party{top:11.4em}.gvh.touch.riding:has(.gvh-party .ally) .gvh-gun{top:calc(env(safe-area-inset-top,0px) + 18.4em)}
.gvh-marks{display:flex;justify-content:center;gap:.3em;height:1.6em}
.gvh-mark{width:1.5em;height:1.5em;padding:.2em;background:rgba(18,21,28,.8);clip-path:var(--cut);color:var(--c)}.gvh-mark svg{width:100%;height:100%;display:block}
.gvh-marks.ready{gap:0}.gvh-marks.ready .gvh-mark{animation:gvh-pulse .5s ease-in-out infinite alternate}
.gvh-eye{height:1.5em;font-size:1em;font-weight:800;color:#ffd24a;text-shadow:0 1px 2px #000}
.gvh-eye span{display:inline-block;width:2.4em;height:1.1em;vertical-align:middle;clip-path:polygon(0 50%,25% 10%,75% 10%,100% 50%,75% 90%,25% 90%);background:linear-gradient(90deg,#ffd24a calc(var(--v,0)*100%),rgba(18,21,28,.8) 0)}
.gvh-boss{position:absolute;top:calc(env(safe-area-inset-top,0px) + 1.6em);left:50%;width:min(40em,56vw);transform:translateX(-50%);text-align:center}
.gvh-boss .gvh-bar{height:1em;margin-top:.25em}.gvh-boss .gvh-bar.guard{height:.4em;width:70%;margin-left:15%}
.gvh.touch .gvh-boss{width:34vw;left:62%}
.gvh-boss .name{font-size:1.2em;letter-spacing:.06em;text-shadow:0 1px 3px #000}
.gvh-lock{width:2.6em;height:2.6em;margin:-1.3em;border:.18em solid #ffd24a;clip-path:polygon(0 0,32% 0,32% 100%,68% 100%,68% 0,100% 0,100% 100%,0 100%)}
.gvh-lock::after{content:'';position:absolute;left:50%;top:50%;width:.4em;height:.4em;margin:-.2em;background:#ffd24a;transform:rotate(45deg)}
.gvh-hit{font-weight:800;font-size:1.25em;margin:-.6em 0 0 -1em;white-space:nowrap;color:var(--c);text-shadow:0 2px 0 var(--ink),0 0 3px var(--ink),1px 0 0 var(--ink),-1px 0 0 var(--ink)}
.gvh-hit.big{font-size:1.75em}.gvh-hit.small{font-size:.95em}
.gvh-cross{position:absolute;left:50%;top:50%;width:1.7em;height:1.7em;margin:-.85em;background:linear-gradient(var(--paper),var(--paper)) 50% 0/2px 32%,linear-gradient(var(--paper),var(--paper)) 50% 100%/2px 32%,linear-gradient(var(--paper),var(--paper)) 0 50%/32% 2px,linear-gradient(var(--paper),var(--paper)) 100% 50%/32% 2px;background-repeat:no-repeat;filter:drop-shadow(0 0 1px #000)}
.gvh-aim{position:absolute;left:50%;top:50%;width:0;height:0;filter:drop-shadow(0 0 1px #000)}
.gvh-aim i{position:absolute;background:var(--paper)}
.gvh-aim i:nth-child(1){width:2px;height:9px;left:-1px;bottom:var(--g,8px)}.gvh-aim i:nth-child(2){width:2px;height:9px;left:-1px;top:var(--g,8px)}
.gvh-aim i:nth-child(3){height:2px;width:9px;top:-1px;right:var(--g,8px)}.gvh-aim i:nth-child(4){height:2px;width:9px;top:-1px;left:var(--g,8px)}
.gvh-aim i:nth-child(5){width:2px;height:2px;left:-1px;top:-1px}
.gvh-mark-hit{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px;--h:#fff;background:linear-gradient(45deg,transparent calc(50% - 1.2px),var(--h) 0 calc(50% + 1.2px),transparent 0),linear-gradient(-45deg,transparent calc(50% - 1.2px),var(--h) 0 calc(50% + 1.2px),transparent 0);-webkit-mask:radial-gradient(circle,transparent 6px,#000 7px);mask:radial-gradient(circle,transparent 6px,#000 7px);filter:drop-shadow(0 0 1px #000)}
.gvh-mark-hit.head{--h:#ffd24a}.gvh-mark-hit.kill{--h:#ff5a48;transform:scale(1.35)}
.gvh-scope{position:absolute;inset:0;background:linear-gradient(#0b0d10,#0b0d10) 50% 50%/2px 84vmin no-repeat,linear-gradient(#0b0d10,#0b0d10) 50% 50%/84vmin 2px no-repeat,radial-gradient(circle at 50% 50%,transparent 41vmin,#0b0d10 42vmin)}
.gvh-scope::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;background:#ff3b3b}
.gvh-gun{position:absolute;right:calc(env(safe-area-inset-right,0px) + 1.6em);bottom:calc(env(safe-area-inset-bottom,0px) + 12.6em);text-align:right;text-shadow:0 1px 2px #000,0 0 4px #000}
.gvh-gun .line{display:flex;justify-content:flex-end;align-items:baseline;gap:.35em;font-variant-numeric:tabular-nums}
.gvh-gun .ammo{font-size:2.6em;line-height:1;font-weight:800}.gvh-gun .ammo.low{color:#ff8a5a}.gvh-gun .reserve{font-size:1.2em}
.gvh-gun .grenades.low{opacity:.5}.gvh-gun .sight,.gvh-gun .other,.gvh-gun .kit,.gvh-gun .grenades{font-size:.85em;opacity:.9}.gvh-gun .posture{color:#ffd24a}
.gvh.touch .gvh-gun{right:auto;bottom:auto;text-align:left;left:calc(env(safe-area-inset-left,0px) + 1em);top:calc(env(safe-area-inset-top,0px) + 8.4em)}.gvh.touch .gvh-gun .line{justify-content:flex-start}
.gvh-warn{position:absolute;left:50%;top:56%;transform:translateX(-50%);color:#ff8a5a;text-shadow:0 1px 2px #000,0 0 4px #000}
.gvh-prompt{position:absolute;left:50%;top:62%;transform:translateX(-50%);padding:.2em .6em;background:#12151cb0;text-shadow:0 1px 2px #000}.gvh-prompt[hidden]{display:none}.gvh-prompt b{color:#ffd24a;margin-right:.4em}
.gvh-load{position:absolute;left:50%;top:57%;width:7em;height:.6em;margin-left:-3.5em;background:rgba(18,21,28,.8);clip-path:var(--cut);overflow:hidden}
.gvh-load i{position:absolute;inset:.12em;transform-origin:0 50%;transform:scaleX(var(--v,0));background:var(--paper)}
.gvh.scoped .gvh-help{display:none}
.gvh-charge{position:relative;height:.55em;margin-top:.15em;background:rgba(18,21,28,.8);clip-path:var(--cut);overflow:hidden}
.gvh-charge i{position:absolute;inset:.12em;transform-origin:0 50%;transform:scaleX(var(--v,0));background:#ff9a3d}
.gvh-charge[data-kind=full] i{background:#fff0a8;animation:gvh-blink .25s steps(2) infinite}
.gvh-charge[data-kind=off] i{background:#c4302b}
.gvh-charge.self{position:absolute;left:50%;top:59.4%;width:11em;height:.85em;margin:0 0 0 -5.5em}
.gvh-note{position:absolute;left:50%;bottom:24%;transform:translateX(-50%);padding:.35em .9em;background:rgba(18,21,28,.8);clip-path:var(--cut);opacity:0;transition:opacity .15s}
.gvh-banner{position:absolute;left:50%;top:26%;transform:translateX(-50%);font-size:1.9em;font-weight:800;letter-spacing:.04em;opacity:0;transition:opacity .2s;text-shadow:0 2px 0 var(--ink),0 0 6px #000}
.gvh-low{position:absolute;inset:0;opacity:0;transition:opacity .4s;box-shadow:inset 0 0 18vmin 2vmin rgba(196,48,43,.75)}
.gvh-help{position:absolute;left:calc(env(safe-area-inset-left,0px) + 1.6em);top:calc(env(safe-area-inset-top,0px) + 7em);padding:.7em .9em;background:rgba(18,21,28,.66);clip-path:var(--cut);font-size:.82em;display:grid;grid-template-columns:auto auto;gap:.15em .9em}
.gvh-help b{color:#ffd24a;font-weight:700}
.gvh-self{display:flex;gap:.3em;height:1.6em}
.gvh [hidden]{display:none!important}
.gvh.calm *{animation:none!important;transition:none!important}
@keyframes gvh-blink{50%{opacity:.45}}@keyframes gvh-pulse{to{transform:scale(1.22);filter:brightness(1.5)}}
`;
