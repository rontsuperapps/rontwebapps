/* Dashboard > New Tactical */
.nt-badges{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:8px}
.nt-badge{background:var(--tsel-gradient);color:#fff;border-radius:10px;padding:8px 12px;min-width:0}
.nt-badge span{display:block;font-size:10px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-badge b{display:block;font-size:20px;font-weight:800;line-height:1.25}
.nt-badge.main{background:linear-gradient(110deg,#14213D,#2B3F6B)}
.nt-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:8px;margin-bottom:8px}
.nt-grid .mg-card{margin:0}
.nt-grid.nt-kendala{grid-template-columns:minmax(0,1fr) minmax(0,3fr);align-items:start}
.nt-chart{position:relative;height:190px;min-width:0}
.nt-donut{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:8px}
.nt-donut canvas{transform:scaleY(.8);filter:drop-shadow(0 8px 6px rgba(20,33,61,.22))}
.nt-legend{max-height:190px;overflow-y:auto;font-size:11px}
.nt-legend div{display:flex;align-items:center;gap:6px;padding:2px 0;color:var(--text-main)}
.nt-legend i{width:8px;height:8px;border-radius:50%;flex:none}
.nt-legend span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-total{font-size:30px;font-weight:800;color:#EC1C24;line-height:1.3}
.nt-reason{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:4px 0;font-size:11px;color:var(--text-main)}
.nt-reason span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-reason i{grid-column:1/-1;height:5px;border-radius:3px;background:var(--tsel-gradient)}
@media(max-width:900px){.nt-grid,.nt-grid.nt-kendala{grid-template-columns:minmax(0,1fr)}.nt-donut{grid-template-columns:minmax(0,1fr)}}
.nt-badges{grid-template-columns:repeat(7,minmax(0,1fr))}
@media(max-width:900px){.nt-badges{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:520px){.nt-badges{grid-template-columns:repeat(2,minmax(0,1fr))}.nt-badge.main{grid-column:1/-1}}
.nt-month-sum{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin:6px 0}
.nt-month-sum small{display:block;font-size:10px;color:var(--text-muted)}
.nt-month-sum b{font-size:18px;color:var(--text-title)}
.nt-month-sum b.up{color:#12A150}
.nt-month-sum b.down{color:#EC1C24}
.nt-month-table{max-height:136px;overflow-y:auto}
.nt-areas{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:4px 20px;margin-top:8px}
.nt-area{display:grid;grid-template-columns:100px minmax(0,1fr) 52px;align-items:center;gap:8px;font-size:11px;color:var(--text-main)}
.nt-area span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt-area div{height:8px;border-radius:4px;background:var(--table-th-bg)}
.nt-area i{display:block;height:100%;border-radius:4px;background:var(--tsel-gradient)}
.nt-area b{text-align:right;color:var(--text-title)}
.nt-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
.nt-month{width:110px;height:28px;margin:0;padding:0 8px;font-size:11.5px}
.nt-areas{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.nt-divider{display:flex;align-items:center;gap:12px;margin:16px 0 10px;font-size:15px;color:var(--text-title)}
.nt-divider::before,.nt-divider::after{content:'';flex:1;height:2px;background:var(--tsel-gradient);border-radius:2px}
.nt-dev{max-height:214px;overflow-y:auto}
.nt-dev th{position:sticky;top:0;z-index:1}
.nt-dev td{white-space:nowrap}
.nt-plus{color:#12A150;font-weight:700}
.nt-minus{color:#EC1C24;font-weight:700}
.nt-sum td{font-weight:800;position:sticky;bottom:0;background:var(--card-bg)}

/* ===== Tiga kartu per baris ===== */
.nt-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px}
.nt-cols>.mg-card,.nt-full>.mg-card{margin:0;display:flex;flex-direction:column}
.nt-full{grid-column:1/-1;min-width:0}
.nt-cols h3{font-size:12px;line-height:1.35}
.nt-cols .nt-head{min-height:28px}
.nt-cols .nt-chart{height:214px}
.nt-cols .nt-areas{display:block;height:214px;overflow-y:auto;padding-right:4px}
.nt-cols .nt-area{grid-template-columns:92px minmax(0,1fr) 48px;height:22px}
.nt-cols .nt-month-table{max-height:none;height:160px;overflow-y:auto}
.nt-cols .nt-reasons{height:214px;overflow-y:auto;padding-right:4px}
.nt-cols .nt-dev{height:214px;max-height:none}
.nt-cols .nt-dev th,.nt-cols .nt-dev td{padding-left:6px;padding-right:6px}
.nt-cols .nt-donut{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
@media(max-width:1199px){.nt-cols{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:767px){.nt-cols{grid-template-columns:minmax(0,1fr)}}

/* ===== Susunan baris: 2 | 3 | 3 | 1, lalu Compare 2 | 2 ===== */
.nt-cols{grid-template-columns:repeat(6,minmax(0,1fr))}
.nt-cols>*{grid-column:span 2}
.nt-cols:not(.nt-compare)>*:nth-child(-n+2),.nt-cols.nt-compare>*{grid-column:span 3}
.nt-cols:not(.nt-compare)>*:nth-child(9){grid-column:1/-1}
.nt-cols:not(.nt-compare)>*:nth-child(9) .nt-reasons{height:auto;max-height:230px}
.nt-cols:not(.nt-compare)>*:nth-child(9) #ntReasons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px}
@media(max-width:1199px){
  .nt-cols{grid-template-columns:repeat(2,minmax(0,1fr))}
  .nt-cols>*,.nt-cols:not(.nt-compare)>*:nth-child(-n+2),.nt-cols.nt-compare>*{grid-column:span 1}
}
@media(max-width:767px){
  .nt-cols{grid-template-columns:minmax(0,1fr)}
  .nt-cols:not(.nt-compare)>*:nth-child(9) #ntReasons{grid-template-columns:minmax(0,1fr)}
}

/* filter, chart geser, dan loading */
.nt-filter{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;margin-bottom:8px}
.nt-field{display:flex;flex-direction:column;gap:2px;font-size:10px;font-weight:600;color:var(--text-muted)}
.nt-field .form-select{width:150px;height:30px;margin:0;padding:0 8px;font-size:11.5px}
.nt-filter .mg-btn{height:30px;padding:0 16px}
.nt-scroll{overflow-x:auto;overflow-y:hidden}
.nt-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:8px;font-size:12px;font-weight:600;color:var(--text-muted)}
.nt-loading[hidden]{display:none}
.nt-loading i{width:18px;height:18px;border-radius:50%;border:3px solid rgba(236,28,36,.2);border-top-color:#EC1C24;animation:nt-spin .8s linear infinite}
@keyframes nt-spin{to{transform:rotate(360deg)}}
@media(max-width:767px){.nt-field{flex:1 1 45%}.nt-field .form-select{width:100%;font-size:16px;height:36px}}

/* Chart diperlebar, tabel bulanan dan deviasi dipersempit */
@media(min-width:1200px){
  #page-newtactical .nt-cols{grid-template-columns:repeat(12,minmax(0,1fr))}
  #page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(-n+2){grid-column:span 6}
  #page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(3),#page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(6){grid-column:span 6}
  #page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(4),#page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(7){grid-column:span 4}
  #page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(5),#page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(8){grid-column:span 2}
  #page-newtactical .nt-cols:not(.nt-compare)>*:nth-child(9){grid-column:1/-1}
  #page-newtactical .nt-cols.nt-compare>*:nth-child(odd){grid-column:span 8}
  #page-newtactical .nt-cols.nt-compare>*:nth-child(even){grid-column:span 4}
  #page-newtactical .nt-area{grid-template-columns:86px minmax(0,1fr) 44px}
  #page-newtactical .nt-month-sum b{font-size:14px}
  #page-newtactical .nt-month-table td,#page-newtactical .nt-month-table th{padding-left:6px;padding-right:6px}
  #page-newtactical .nt-dev td,#page-newtactical .nt-dev th{padding-left:4px;padding-right:4px;font-size:10.5px}
  #page-newtactical .nt-dev th{font-size:9px;white-space:normal;line-height:1.2}
}
