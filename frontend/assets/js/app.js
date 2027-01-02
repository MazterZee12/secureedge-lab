(function(){
  "use strict";

  var devices = [];

  var alerts = [];

  var services = [
    {name:"MQTT Broker", sub:"Mosquitto", desc:"Menerima telemetry dari device",
     metric:"1883", metricLabel:"port lokal",
     rows:[["Port","127.0.0.1:1883"],["Topic","secureedge/devices/+/telemetry"]]},
    {name:"Backend API", sub:"FastAPI", desc:"API telemetry dan device untuk dashboard",
     metric:"8000", metricLabel:"port lokal",
     rows:[["Port","127.0.0.1:8000"],["Endpoint","/api/devices"]]},
    {name:"Database", sub:"PostgreSQL", desc:"Menyimpan telemetry device",
     metric:"5433", metricLabel:"port host",
     rows:[["Port host","127.0.0.1:5433"],["Tabel","telemetry"]]}
  ];

  var titles = {
    overview:["Overview","Kondisi device dan alert di lab saat ini."],
    devices:["Devices","Semua device yang terdeteksi di jaringan lab."],
    alerts:["Alerts","Kejadian yang perlu diperiksa."],
    system:["System","Status MQTT, backend, dan database."]
  };

  var selectedAlert = null;
  var filter = "all";
  var live = true;
  var telemetry = 0;
  var rangeHours = 1;
  var gateway = {cpu:18, ram:41, disk:56, temp:52};
  var env = [{t:0,h:0},{t:0,h:0}];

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
      loadData();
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
          '<td data-label="Baterai">' + trustCell(d) + '</td></tr>';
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
        '<td data-label="Baterai">' + trustCell(d) + '</td></tr>';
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
    if (!a) {
      $("alertDetail").innerHTML = "<p>Belum ada alert.</p>";
      $("ackBtn").disabled = true;
      $("ackBtn").textContent = "Tidak ada alert";
      $("quarantineBtn").disabled = true;
      $("quarantineBtn").textContent = "Karantina device";
      return;
    }
    $("alertDetail").innerHTML =
      '<p><b>' + esc(a.title) + '</b></p>' +
      '<p>' + esc(a.detail) + '</p>' +
      '<p class="rec"><b>Yang sebaiknya dilakukan:</b> ' + esc(a.rec) + '</p>';
    $("ackBtn").disabled = a.acked;
    $("ackBtn").textContent = a.acked ? "Sudah ditangani" : "Tandai sudah ditangani";
    $("quarantineBtn").disabled = true;
    $("quarantineBtn").textContent = "Karantina device";
    document.querySelectorAll("[data-alert]").forEach(function(b){
      b.addEventListener("click", function(){
        selectedAlert = Number(b.getAttribute("data-alert"));
        renderAlerts();
        if (!$("view-overview").hidden) show("alerts");
      });
    });
  }
  $("ackBtn").addEventListener("click", function(){
    var a = currentAlert();
    if (!a) return;
    fetch(API_BASE + "/api/alerts/" + a.id + "/ack", {method: "POST"})
      .then(function(r){ if (!r.ok) throw new Error("API " + r.status); a.acked = true; })
      .then(function(){ renderAlerts(); renderStats(); })
      .catch(function(err){ console.error(err); });
  });
  $("quarantineBtn").addEventListener("click", function(){});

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
    var metersEl = $("meters");
    var metersPanel = metersEl ? metersEl.closest(".panel") : null;
    if (metersPanel) metersPanel.remove();
    var meters = [
      ["CPU", gateway.cpu, gateway.cpu + "%"],
      ["RAM", gateway.ram, gateway.ram + "%"],
      ["Disk", gateway.disk, gateway.disk + "%"],
      ["Suhu SoC", Math.round(gateway.temp/85*100), gateway.temp + " °C"]
    ];
    if ($("meters")) $("meters").innerHTML = meters.map(function(m){
      return '<div class="meter"><span>' + m[0] + '</span>' +
        '<span class="bar"><i style="width:' + m[1] + '%"></i></span>' +
        '<span class="val">' + m[2] + '</span></div>';
    }).join("");
  }

  /* ---------- Data API asli ---------- */
  var API_BASE = "http://127.0.0.1:8000";
  function loadData(){
    if (!live) return;
    fetch(API_BASE + "/api/devices")
      .then(function(r){ if (!r.ok) throw new Error("API " + r.status); return r.json(); })
      .then(function(data){
        devices = data.devices.map(function(d){
          var seen = Math.max(0, Math.round((Date.now() - new Date(d.recorded_at)) / 1000));
          return {
            id: d.device_id, name: d.device_id, type: "Sensor", ip: "-", fw: "-",
            status: seen <= 60 ? "online" : "stale", lastSeen: seen, trust: d.battery_pct,
            temperature_c: d.temperature_c, humidity_pct: d.humidity_pct
          };
        });
        if (!devices.length) {
          env = [{t:0,h:0},{t:0,h:0}]; telemetry = 0;
          renderStats(); renderChart(); renderOverviewDevices(); renderDevices(); renderAlerts(); renderSystem();
          return null;
        }
        return fetch(API_BASE + "/api/devices/" + encodeURIComponent(devices[0].id) + "/telemetry?limit=20")
          .then(function(r){ if (!r.ok) throw new Error("API " + r.status); return r.json(); });
      })
      .then(function(data){
        if (!data) return;
        var rows = data.telemetry.slice().reverse();
        telemetry = rows.length;
        env = rows.map(function(r){ return {t:r.temperature_c, h:r.humidity_pct}; });
        if (env.length === 1) env.push(env[0]);
        renderStats(); renderChart(); renderOverviewDevices(); renderDevices(); renderAlerts(); renderSystem();
      })
      .then(function(){
        return fetch(API_BASE + "/api/alerts")
          .then(function(r){ return r.ok ? r.json() : {alerts: []}; })
          .then(function(data){
            alerts = data.alerts.map(function(a){
              return {
                id: a.id, sev: a.severity, title: a.title,
                meta: a.device_id + " - " + new Date(a.created_at).toLocaleString(),
                detail: a.detail,
                rec: "Periksa device dan kondisi ruangan, lalu tandai sudah ditangani.",
                acked: a.acknowledged
              };
            });
            if (!selectedAlert && alerts.length) selectedAlert = alerts[0].id;
            renderStats(); renderAlerts();
          });
      })
      .catch(function(err){
        $("liveText").textContent = "API offline";
        console.error(err);
      });
  }
  $("pauseBtn").addEventListener("click", function(){
    live = !live;
    $("pauseBtn").textContent = live ? "Jeda" : "Lanjutkan";
    $("live").classList.toggle("paused", !live);
    $("liveText").textContent = live ? "Live - API" : "Dijeda";
  });

  renderStats(); renderChart(); renderOverviewDevices();
  renderDevices(); renderAlerts(); renderSystem();
  loadData();
  setInterval(loadData, 5000);
})();
