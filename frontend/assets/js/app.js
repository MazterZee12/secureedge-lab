(function(){
  "use strict";

  var devices = [
    {id:"gw-01",   name:"Raspberry Pi Gateway", type:"Gateway",       ip:"192.168.1.10", fw:"v2.4.1", status:"online",    lastSeen:4,    trust:98},
    {id:"esp-01",  name:"ESP32 Sensor Suhu",    type:"Sensor",        ip:"192.168.1.21", fw:"v1.8.0", status:"online",    lastSeen:9,    trust:94},
    {id:"esp-02",  name:"ESP32 Sensor Gerak",   type:"Sensor",        ip:"192.168.1.22", fw:"v1.8.0", status:"online",    lastSeen:14,   trust:92},
    {id:"cam-01",  name:"ESP32-CAM Pintu",      type:"Kamera",        ip:"192.168.1.30", fw:"v1.5.2", status:"online",    lastSeen:22,   trust:88},
    {id:"plug-01", name:"Smart Plug Lab",       type:"Aktuator",      ip:"192.168.1.41", fw:"v3.0.4", status:"online",    lastSeen:31,   trust:90},
    {id:"esp-03",  name:"ESP32 Sensor Gas",     type:"Sensor",        ip:"192.168.1.23", fw:"v1.6.7", status:"stale",     lastSeen:780,  trust:76},
    {id:"node-02", name:"MQTT Relay Node",      type:"Relay",         ip:"192.168.1.12", fw:"v2.1.0", status:"stale",     lastSeen:1260, trust:81},
    {id:"unk-01",  name:"Unknown Device",       type:"Tidak dikenal", ip:"192.168.1.87", fw:"—",      status:"untrusted", lastSeen:47,   trust:12}
  ];

  var alerts = [
    {id:1, sev:"critical", title:"Device tidak dikenal mencoba bergabung", meta:"Unknown Device · 192.168.1.87 · 2 menit lalu", acked:false,
     detail:"Device dengan IP 192.168.1.87 mencoba terhubung ke broker MQTT tanpa kredensial yang terdaftar. Sudah 14 kali gagal autentikasi dalam 3 menit.",
     rec:"Jangan setujui device ini. Cek perangkat baru di jaringan, ganti password MQTT, dan aktifkan allowlist MAC address di gateway."},
    {id:2, sev:"high", title:"Banyak kegagalan login MQTT", meta:"MQTT Broker · 11 menit lalu", acked:false,
     detail:"Broker mencatat 38 percobaan login gagal dalam 10 menit, padahal normalnya 0–2 per jam. Hampir semuanya dari satu alamat IP.",
     rec:"Batasi percobaan login per IP, aktifkan TLS untuk MQTT, dan pastikan tidak ada kredensial default yang masih aktif."},
    {id:3, sev:"medium", title:"Sensor gas berhenti mengirim data", meta:"ESP32 Sensor Gas · 13 menit lalu", acked:false,
     detail:"Sensor gas tidak mengirim telemetry selama 13 menit, padahal biasanya tiap 10 detik. Kredensialnya valid, jadi kemungkinan masalah daya atau Wi-Fi.",
     rec:"Periksa catu daya dan jarak ke access point. Kalau sering terulang, tambahkan watchdog timer di firmware."},
    {id:4, sev:"medium", title:"Firmware kamera belum diperbarui", meta:"ESP32-CAM Pintu · 1 jam lalu", acked:false,
     detail:"Kamera masih memakai firmware v1.5.2. Versi v1.7.0 menambal celah di endpoint streaming lokal, dan kamera ini menghadap area pintu.",
     rec:"Update firmware di luar jam sibuk dan verifikasi checksum image sebelum flashing."}
  ];

  var services = [
    {name:"MQTT Broker", sub:"Mosquitto", desc:"Menerima telemetry dari device lewat topic lab/#",
     metric:"12 ms", metricLabel:"latensi",
     rows:[["Latensi","12 ms"],["Client terhubung","6"],["Pesan ditolak","14"]]},
    {name:"Backend API", sub:"FastAPI", desc:"Autentikasi, pembuatan alert, dan API untuk dashboard",
     metric:"38 ms", metricLabel:"respons rata-rata",
     rows:[["Respons rata-rata","38 ms"],["Uptime 30 hari","99,9%"],["Versi","v1.4.0"]]},
    {name:"Database", sub:"PostgreSQL", desc:"Menyimpan device, telemetry, dan alert",
     metric:"42 MB", metricLabel:"ukuran data",
     rows:[["Ukuran data","42 MB"],["Koneksi aktif","8 / 100"],["Backup terakhir","48 menit lalu"]]}
  ];

  var titles = {
    overview:["Overview","Kondisi device dan alert di lab saat ini."],
    devices:["Devices","Semua device yang terdeteksi di jaringan lab."],
    alerts:["Alerts","Kejadian yang perlu diperiksa."],
    system:["System","Status MQTT, backend, dan database."]
  };

  var selectedAlert = 1;
  var filter = "all";
  var live = true;
  var telemetry = 148;
  var rangeHours = 1;
  var gateway = {cpu:18, ram:41, disk:56, temp:52};
  var env = [];

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  }); }
  function fmt(n,d){ return n.toFixed(d).replace(".",","); }
  function ago(sec){
    if (sec < 60) return sec + " detik lalu";
    if (sec < 3600) return Math.floor(sec/60) + " menit lalu";
    return Math.floor(sec/3600) + " jam lalu";
  }
  function label(s){ return s === "online" ? "Online" : s === "stale" ? "Stale" : "Untrusted"; }
  function activeAlerts(){ return alerts.filter(function(a){ return !a.acked; }); }

  /* ---------- Navigasi ---------- */
  function show(view){
    ["overview","devices","alerts","system"].forEach(function(v){
      $("view-" + v).hidden = v !== view;
    });
    document.querySelectorAll(".nav-btn").forEach(function(b){
      b.classList.toggle("active", b.getAttribute("data-view") === view);
    });
    $("pageTitle").textContent = titles[view][0];
    $("pageSub").textContent = titles[view][1];
    document.body.classList.remove("nav-open");
    window.scrollTo(0,0);
  }
  document.querySelectorAll(".nav-btn").forEach(function(b){
    b.addEventListener("click", function(){ show(b.getAttribute("data-view")); });
  });
  document.querySelectorAll("[data-goto]").forEach(function(b){
    b.addEventListener("click", function(){ show(b.getAttribute("data-goto")); });
  });
  $("menuBtn").addEventListener("click", function(){
    if (window.innerWidth <= 1100) document.body.classList.toggle("nav-open");
    else $("layout").classList.toggle("collapsed");
  });
  $("backdrop").addEventListener("click", function(){
    document.body.classList.remove("nav-open");
  });
  $("bellBtn").addEventListener("click", function(){ show("alerts"); });
  document.addEventListener("keydown", function(e){
    var tag = (e.target && e.target.tagName) || "";
    if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA"){
      e.preventDefault();
      $("headerSearch").focus();
    }
  });

  /* ---------- Statistik ---------- */
  function renderStats(){
    var online = devices.filter(function(d){ return d.status === "online"; }).length;
    $("statOnline").textContent = online;
    $("statOnlineNote").textContent = "dari " + devices.length + " device";
    var act = activeAlerts();
    var crit = act.filter(function(a){ return a.sev === "critical"; }).length;
    $("statAlerts").textContent = act.length;
    var note = $("statAlertsNote");
    note.className = "badge " + (crit ? "red" : "green");
    note.textContent = crit ? crit + " critical" : "tidak ada critical";
    $("navCount").textContent = act.length;
    $("navCount").style.display = act.length ? "" : "none";
    $("bellCount").textContent = act.length;
    $("bellCount").style.display = act.length ? "" : "none";
    $("statTelemetry").textContent = telemetry;
  }

  /* ---------- Grafik ---------- */
  function genEnv(hours){
    var out = [], amp = hours === 1 ? 0.5 : hours === 6 ? 1.4 : 2.6;
    for (var i = 0; i < 37; i++){
      var phase = i / 36;
      var wave = Math.sin(phase * Math.PI * (hours === 24 ? 2 : 1.2));
      out.push({
        t: Math.round((27.4 + wave * amp + (Math.random() - 0.5) * 0.35) * 10) / 10,
        h: Math.round(Math.max(42, Math.min(86, 63 - wave * amp * 3.4 + (Math.random() - 0.5) * 2.2)))
      });
    }
    return out;
  }
  env = genEnv(1);

  var W = 680, H = 260, pL = 40, pR = 44, pT = 14, pB = 28;
  function cx(i){ return pL + (W - pL - pR) * i / (env.length - 1); }
  function cyT(v){ return pT + (H - pT - pB) * (1 - (v - 23) / 10); }
  function cyH(v){ return pT + (H - pT - pB) * (1 - (v - 35) / 55); }

  function renderChart(){
    var g = "";
    [24,27,30,33].forEach(function(v){
      g += '<line x1="' + pL + '" x2="' + (W-pR) + '" y1="' + cyT(v) + '" y2="' + cyT(v) + '" stroke="var(--border)"/>' +
           '<text x="' + (pL-7) + '" y="' + (cyT(v)+4) + '" text-anchor="end" font-size="11" fill="var(--muted)">' + v + '°</text>';
    });
    [40,55,70,85].forEach(function(v){
      g += '<text x="' + (W-pR+7) + '" y="' + (cyH(v)+4) + '" font-size="11" fill="var(--muted)">' + v + '%</text>';
    });
    g += '<text x="' + pL + '" y="' + (H-6) + '" font-size="11" fill="var(--faint)">' +
         (rangeHours === 1 ? "60 menit lalu" : rangeHours + " jam lalu") + '</text>' +
         '<text x="' + (W-pR) + '" y="' + (H-6) + '" text-anchor="end" font-size="11" fill="var(--faint)">sekarang</text>';
    $("grid").innerHTML = g;

    $("tempLine").setAttribute("d", env.map(function(p,i){
      return (i ? "L" : "M") + cx(i).toFixed(1) + " " + cyT(p.t).toFixed(1);
    }).join(" "));
    var humD = env.map(function(p,i){
      return (i ? "L" : "M") + cx(i).toFixed(1) + " " + cyH(p.h).toFixed(1);
    }).join(" ");
    $("humLine").setAttribute("d", humD);
    $("humArea").setAttribute("d",
      humD + " L" + cx(env.length-1).toFixed(1) + " " + (H-pB) +
      " L" + cx(0).toFixed(1) + " " + (H-pB) + " Z");

    var last = env[env.length - 1];
    $("tempDot").setAttribute("cx", cx(env.length-1)); $("tempDot").setAttribute("cy", cyT(last.t));
    $("humDot").setAttribute("cx", cx(env.length-1));  $("humDot").setAttribute("cy", cyH(last.h));
    $("legendTemp").textContent = fmt(last.t,1) + " °C";
    $("legendHum").textContent = last.h + "%";

    var tAvg = env.reduce(function(s,p){ return s+p.t; },0) / env.length;
    var hAvg = env.reduce(function(s,p){ return s+p.h; },0) / env.length;
    $("footTempAvg").textContent = fmt(tAvg,1) + " °C";
    $("footTempMax").textContent = fmt(Math.max.apply(null, env.map(function(p){ return p.t; })),1) + " °C";
    $("footHumAvg").textContent = Math.round(hAvg) + "%";
    $("footHumRange").textContent =
      Math.min.apply(null, env.map(function(p){ return p.h; })) + "–" +
      Math.max.apply(null, env.map(function(p){ return p.h; })) + "%";
  }

  var chart = $("chart"), tip = $("tip");
  function hover(e){
    var r = chart.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * W;
    var i = Math.max(0, Math.min(env.length-1, Math.round((x-pL)/(W-pL-pR)*(env.length-1))));
    var p = env[i];
    var mins = Math.round((env.length-1-i)/(env.length-1)*rangeHours*60);
    var when = mins === 0 ? "sekarang" : mins < 60 ? mins + " menit lalu" : fmt(mins/60,1) + " jam lalu";
    var line = $("hoverLine");
    line.setAttribute("x1", cx(i)); line.setAttribute("x2", cx(i));
    line.setAttribute("y1", pT); line.setAttribute("y2", H-pB);
    line.setAttribute("opacity", "1");
    tip.innerHTML = when + "<br>Suhu " + fmt(p.t,1) + " °C · Kelembapan " + p.h + "%";
    tip.style.left = (cx(i)/W*r.width) + "px";
    tip.style.top = (Math.min(cyT(p.t), cyH(p.h))/H*r.height) + "px";
    tip.style.opacity = "1";
  }
  chart.addEventListener("mousemove", hover);
  chart.addEventListener("touchmove", function(e){ if (e.touches[0]) hover(e.touches[0]); }, {passive:true});
  chart.addEventListener("mouseleave", function(){
    tip.style.opacity = "0";
    $("hoverLine").setAttribute("opacity","0");
  });
  document.querySelectorAll("[data-range]").forEach(function(b){
    b.addEventListener("click", function(){
      rangeHours = Number(b.getAttribute("data-range"));
      document.querySelectorAll("[data-range]").forEach(function(x){ x.classList.toggle("active", x === b); });
      env = genEnv(rangeHours);
      renderChart();
    });
  });

  /* ---------- Devices ---------- */
  function devCell(d){
    return '<div class="dev-name">' + esc(d.name) + '</div><div class="dev-id mono">' + esc(d.id) + '</div>';
  }
  function statusCell(d){
    return '<span class="status ' + d.status + '">' + label(d.status) + '</span>';
  }
  function trustCell(d){
    return '<span class="trust' + (d.trust < 40 ? " low" : "") + '">' + d.trust + '</span>';
  }
  function renderOverviewDevices(){
    var order = {untrusted:0, stale:1, online:2};
    $("overviewDevices").innerHTML = devices.slice()
      .sort(function(a,b){ return order[a.status] - order[b.status]; })
      .slice(0,5)
      .map(function(d){
        return '<tr><td>' + devCell(d) + '</td>' +
          '<td data-label="Status">' + statusCell(d) + '</td>' +
          '<td data-label="Terakhir terlihat">' + ago(d.lastSeen) + '</td>' +
          '<td data-label="Trust">' + trustCell(d) + '</td></tr>';
      }).join("");
  }
  function renderDevices(){
    var q = ($("search").value || "").toLowerCase().trim();
    var rows = devices.filter(function(d){
      if (filter !== "all" && d.status !== filter) return false;
      return !q || (d.name + " " + d.type + " " + d.ip + " " + d.id).toLowerCase().indexOf(q) !== -1;
    });
    $("deviceTable").innerHTML = rows.map(function(d){
      return '<tr><td>' + devCell(d) + '</td>' +
        '<td data-label="Tipe">' + esc(d.type) + '</td>' +
        '<td data-label="IP" class="mono">' + esc(d.ip) + '</td>' +
        '<td data-label="Firmware" class="mono">' + esc(d.fw) + '</td>' +
        '<td data-label="Status">' + statusCell(d) + '</td>' +
        '<td data-label="Terakhir terlihat">' + ago(d.lastSeen) + '</td>' +
        '<td data-label="Trust">' + trustCell(d) + '</td></tr>';
    }).join("");
    $("deviceEmpty").hidden = rows.length > 0;
    var n = function(s){ return devices.filter(function(d){ return d.status === s; }).length; };
    $("deviceSummary").textContent = devices.length + " device terdeteksi · " +
      n("online") + " online · " + n("stale") + " stale · " + n("untrusted") + " untrusted";
  }
  document.querySelectorAll("[data-filter]").forEach(function(b){
    b.addEventListener("click", function(){
      filter = b.getAttribute("data-filter");
      document.querySelectorAll("[data-filter]").forEach(function(x){ x.classList.toggle("active", x === b); });
      renderDevices();
    });
  });
  $("search").addEventListener("input", function(){
    $("headerSearch").value = $("search").value;
    renderDevices();
  });
  $("headerSearch").addEventListener("input", function(){
    $("search").value = $("headerSearch").value;
    renderDevices();
  });
  $("headerSearch").addEventListener("keydown", function(e){
    if (e.key === "Enter") show("devices");
  });

  /* ---------- Alerts ---------- */
  function alertRow(a){
    return '<button type="button" class="alert-row' + (a.id === selectedAlert ? " selected" : "") +
      '" data-alert="' + a.id + '">' +
      '<span class="dot ' + a.sev + '"></span>' +
      '<span><b>' + esc(a.title) + '</b><small>' + esc(a.meta) + '</small></span>' +
      (a.acked ? '<span class="done badge green">Ditangani</span>' : '') +
      '</button>';
  }
  function currentAlert(){
    return alerts.filter(function(a){ return a.id === selectedAlert; })[0] || alerts[0];
  }
  function renderAlerts(){
    $("overviewAlerts").innerHTML = alerts.slice(0,3).map(alertRow).join("");
    $("alertList").innerHTML = alerts.map(alertRow).join("");
    $("alertSummary").textContent = activeAlerts().length + " aktif dari " + alerts.length + " alert";
    var a = currentAlert();
    $("alertDetail").innerHTML =
      '<p><b>' + esc(a.title) + '</b></p>' +
      '<p>' + esc(a.detail) + '</p>' +
      '<p class="rec"><b>Yang sebaiknya dilakukan:</b> ' + esc(a.rec) + '</p>';
    $("ackBtn").disabled = a.acked;
    $("ackBtn").textContent = a.acked ? "Sudah ditangani" : "Tandai sudah ditangani";
    var unk = devices[7];
    $("quarantineBtn").disabled = a.id !== 1 || unk.status !== "untrusted";
    $("quarantineBtn").textContent = unk.status === "untrusted" ? "Karantina device" : "Device terkarantina";
    document.querySelectorAll("[data-alert]").forEach(function(b){
      b.addEventListener("click", function(){
        selectedAlert = Number(b.getAttribute("data-alert"));
        renderAlerts();
        if (!$("view-overview").hidden) show("alerts");
      });
    });
  }
  $("ackBtn").addEventListener("click", function(){
    currentAlert().acked = true;
    renderAlerts(); renderStats();
  });
  $("quarantineBtn").addEventListener("click", function(){
    devices[7].status = "stale";
    devices[7].trust = 0;
    renderAlerts(); renderStats(); renderDevices(); renderOverviewDevices();
  });

  /* ---------- System ---------- */
  function sysRow(s){
    return '<div class="sys-row"><span class="dot"></span>' +
      '<span><b>' + esc(s.name) + '</b><small>' + esc(s.sub) + '</small></span>' +
      '<span class="meta">' + esc(s.metric) + '<span>' + esc(s.metricLabel) + '</span></span></div>';
  }
  function renderSystem(){
    $("overviewSystem").innerHTML = services.map(sysRow).join("");
    $("systemList").innerHTML = services.map(sysRow).join("");
    $("systemCards").innerHTML = services.map(function(s){
      return '<div class="panel sys-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">' +
          '<h3>' + esc(s.name) + '</h3><span class="state">Online</span></div>' +
        '<p class="desc">' + esc(s.sub) + ' — ' + esc(s.desc) + '</p>' +
        '<dl>' + s.rows.map(function(r){
          return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
        }).join("") + '</dl></div>';
    }).join("");
    var meters = [
      ["CPU", gateway.cpu, gateway.cpu + "%"],
      ["RAM", gateway.ram, gateway.ram + "%"],
      ["Disk", gateway.disk, gateway.disk + "%"],
      ["Suhu SoC", Math.round(gateway.temp/85*100), gateway.temp + " °C"]
    ];
    $("meters").innerHTML = meters.map(function(m){
      return '<div class="meter"><span>' + m[0] + '</span>' +
        '<span class="bar"><i style="width:' + m[1] + '%"></i></span>' +
        '<span class="val">' + m[2] + '</span></div>';
    }).join("");
  }

  /* ---------- Simulasi live ---------- */
  function tick(){
    if (!live) return;
    telemetry = Math.max(110, Math.min(190, telemetry + Math.round((Math.random()-0.5)*14)));
    var last = env[env.length-1];
    env.push({
      t: Math.round(Math.max(24, Math.min(32, last.t + (Math.random()-0.5)*0.3)) * 10) / 10,
      h: Math.round(Math.max(42, Math.min(86, last.h + (Math.random()-0.5)*2)))
    });
    env.shift();
    devices.forEach(function(d){
      if (d.status === "online") d.lastSeen = Math.floor(Math.random()*35) + 2;
      else d.lastSeen += 3;
    });
    gateway.cpu = Math.max(9, Math.min(38, gateway.cpu + Math.round((Math.random()-0.5)*8)));
    gateway.ram = Math.max(36, Math.min(48, gateway.ram + Math.round((Math.random()-0.5)*3)));
    gateway.temp = Math.max(48, Math.min(58, gateway.temp + Math.round((Math.random()-0.5)*2)));
    renderStats(); renderChart(); renderOverviewDevices(); renderDevices(); renderSystem();
  }
  $("pauseBtn").addEventListener("click", function(){
    live = !live;
    $("pauseBtn").textContent = live ? "Jeda" : "Lanjutkan";
    $("live").classList.toggle("paused", !live);
    $("liveText").textContent = live ? "Live · simulasi" : "Dijeda";
  });

  renderStats(); renderChart(); renderOverviewDevices();
  renderDevices(); renderAlerts(); renderSystem();
  setInterval(tick, 2500);
})();
