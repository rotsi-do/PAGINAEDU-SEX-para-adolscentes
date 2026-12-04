/* comun.js — archivo principal de EDU-SEX */

(function () {

  // ===== SUPABASE =====
  var SUPABASE_URL = "https://gzggaqsaslpalvpnlxni.supabase.co";
  var SUPABASE_KEY = "sb_publishable_Ag5BLs_WAYwSE__oIi_tYg_V8gd9oEX";

  // Si la página no cargó la librería de Supabase, se carga aquí.
  // Así no hace falta poner la etiqueta <script> de Supabase en cada página.
  if (!window.supabase) {
    document.write('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"><\/script>');
  }

  // El cliente se crea la primera vez que alguien usa TP.db
  var clienteDb = null;
  function obtenerDb() {
    if (!clienteDb && window.supabase) {
      clienteDb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
    return clienteDb;
  }

  var enAdmin = location.pathname.indexOf("/administradores/") !== -1;

  var SIN_LOGIN = false;

  var LOGIN = SIN_LOGIN ? "../index.html" : "../acceso.html";
  var INICIO_USUARIO = "../usuarios/bienvenidausuario.html";
  var INICIO_ADMIN = "../administradores/bienvenidaadmin.html";
  var PORTADA = "../index.html";

  var LOGO = "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiNQ3VMfQySk9nmjsa-rmown0yQLCHeQHEmL5Mos6XG0CVAzgaN-f7jCEFpNV5j_jij_7QXpq8c7VXq0wIdQoEKHBilBZWnd5sHvw4WgEE3dfg75qot8ME2CroAHWvxwg/s1600/";

  function leer(clave, porDefecto) {
    try {
      return JSON.parse(localStorage.getItem(clave)) || porDefecto;
    } catch (e) {
      return porDefecto;
    }
  }

  function fechaLocal(d) {
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  window.addEventListener("pageshow", function (e) {
    if (e.persisted && !localStorage.getItem("tp_sesion") &&
        (enAdmin || location.pathname.indexOf("/usuarios/") !== -1)) {
      location.href = LOGIN;
    }
  });

  var TP = window.TP = { sesion: null };
  Object.defineProperty(TP, "db", { get: obtenerDb });

  // ===== SESIONES =====

  TP.entrar = function (opciones) {

    var s = leer("tp_sesion", null);

    // Solo vale la sesión que se creó al iniciar sesión con Supabase
    var existe = s && (s.supabase || (SIN_LOGIN && s.invitado));

    if (SIN_LOGIN && (!s || !existe)) {
      s = {
        usuario: "Invitado-" + Math.floor(1000 + Math.random() * 9000),
        rol: "usuario",
        invitado: true
      };

      localStorage.setItem("tp_sesion", JSON.stringify(s));
      existe = true;
    }

    if (!s || !existe) {
      localStorage.removeItem("tp_sesion");
      location.href = LOGIN;
      return null;
    }

    if ((enAdmin || (opciones && opciones.admin)) && s.rol !== "admin") {
      location.href = INICIO_USUARIO;
      return null;
    }

    if (!enAdmin && s.rol === "admin") {
      location.href = INICIO_ADMIN;
      return null;
    }

    TP.sesion = s;

    if (s.rol === "usuario") {
      var dias = leer("tp_visitas_dia", {});
      var hoy = fechaLocal(new Date());

      dias[hoy] = (dias[hoy] || 0) + 1;

      localStorage.setItem("tp_visitas_dia", JSON.stringify(dias));
    }

    verificar(s);

    return s;
  };

  // Borra la sesión guardada y manda al inicio de sesión
  function cerrarLocal() {
    localStorage.removeItem("tp_sesion");
    location.href = LOGIN;
  }

  // Confirma en Supabase que la sesión es real y que el rol guardado es el correcto.
  // Si Supabase no responde o no da permiso, NO te saca: solo actúa con respuestas claras.
  // Confirma la sesión de Supabase y sincroniza nombre y rol desde perfiles.
  function verificar(s) {
    if (SIN_LOGIN || !s.supabase || !TP.db) return;

    TP.db.auth.getSession()
      .then(function (r) {
        if (r.error) {
          console.error("Error al verificar la sesión:", r.error);
          return;
        }

        // Si no hay sesión válida en Supabase, cerrar la sesión local.
        if (!r.data.session) {
          cerrarLocal();
          return;
        }

        var usuarioId = r.data.session.user.id;

        // Obtener el nombre y el rol actual del perfil en la base de datos.
        return TP.db.from("perfiles")
          .select("nombre, rol")
          .eq("id", usuarioId)
          .single()
          .then(function (p) {
            if (p.error || !p.data) {
              console.error("No se pudo obtener el perfil:", p.error);
              return;
            }

            var rolAnterior = s.rol;

            // Actualizar el nombre aunque el rol no haya cambiado.
            s.usuario = p.data.nombre || s.usuario;
            s.rol = p.data.rol || s.rol;

            localStorage.setItem("tp_sesion", JSON.stringify(s));
            TP.sesion = s;

            // Redirigir únicamente si cambió el rol.
            if (rolAnterior !== s.rol) {
              location.href = (s.rol === "admin")
                ? INICIO_ADMIN
                : INICIO_USUARIO;
            }
          });
      })
      .catch(function (error) {
        console.error("Error inesperado al verificar la sesión:", error);
      });
  }

  // ===== CERRAR SESIÓN =====

  TP.salir = function () {
    localStorage.removeItem("tp_sesion");
    var d = TP.db;
    return d ? d.auth.signOut().catch(function () {}) : Promise.resolve();
  };

  // ===== ESTADÍSTICAS DE TEMAS =====

  TP.tema = function (nombre) {
    var temas = leer("tp_temas", {});

    temas[nombre] = (temas[nombre] || 0) + 1;

    localStorage.setItem("tp_temas", JSON.stringify(temas));
  };

  // ===== HISTORIAL =====

  TP.historial = function (texto, tema) {
    if (!TP.sesion || !texto) return;

    var h = leer("tp_historial", []);

    h.push({
      usuario: TP.sesion.usuario,
      texto: String(texto).slice(0, 300),
      tema: tema || "Otro",
      fecha: new Date().toISOString()
    });

    localStorage.setItem("tp_historial", JSON.stringify(h.slice(-500)));
  };

  // ===== TIPOGRAFÍA CUTE (Google Fonts, con respaldo) =====

  function cargarFuentes() {
    if (document.getElementById("fuentes-edusex")) return;

    var f = document.createElement("link");
    f.id = "fuentes-edusex";
    f.rel = "stylesheet";
    f.href = "https://fonts.googleapis.com/css2?family=Quicksand:wght@500;600;700&family=Baloo+2:wght@700;800&display=swap";
    document.head.appendChild(f);
  }

  // ===== ENCABEZADO GENERAL EDU-SEX =====

  TP.encabezado = function () {
        if (document.getElementById("encabezado-edusex")) return;

    var contenido = document.querySelector("main");

    if (!contenido) return;

    cargarFuentes();

    if (!document.getElementById("estilos-encabezado-edusex")) {

      var estiloEncabezado = document.createElement("style");
      estiloEncabezado.id = "estilos-encabezado-edusex";

      estiloEncabezado.textContent = `
        #encabezado-edusex {
          width: 100%;
          box-sizing: border-box;
          min-height: 110px;
          margin: 0 0 25px;
          padding: 20px 125px 20px 24px;
          display: flex;
          align-items: center;
          gap: 18px;
          background:
            radial-gradient(circle at 8% 20%, rgba(255, 255, 255, 0.9) 0, transparent 28%),
            radial-gradient(circle at 75% 110%, rgba(214, 188, 250, 0.55) 0, transparent 45%),
            linear-gradient(120deg, #ffd9ea, #eadcfb 55%, #fff4fa);
          border: 3px solid #fff;
          border-radius: 28px;
          box-shadow:
            0 0 0 2px #f0cfe6,
            0 8px 22px rgba(150, 100, 170, 0.18);
          position: relative;
          overflow: hidden;
          font-family: "Quicksand", "Trebuchet MS", "Segoe UI", sans-serif;
        }

        /* corazón grande de fondo */
        #encabezado-edusex::after {
          content: "♡";
          position: absolute;
          right: 18px;
          bottom: -38px;
          font-size: 130px;
          color: rgba(183, 120, 190, 0.16);
          pointer-events: none;
        }

        /* brillitos */
        #encabezado-edusex::before {
          content: "✦  ˚  ✧  ·  ✦";
          position: absolute;
          top: 8px;
          right: 140px;
          font-size: 14px;
          letter-spacing: 8px;
          color: rgba(190, 120, 190, 0.45);
          pointer-events: none;
        }

        #encabezado-edusex .simbolo-edusex {
          width: 64px;
          height: 64px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: #fff;
          border: 3px dashed #e3b8dd;
          font-size: 32px;
          box-shadow: 0 4px 12px rgba(190, 120, 190, 0.22);
          animation: flotar-edusex 3.6s ease-in-out infinite;
        }

        @keyframes flotar-edusex {
          0%, 100% { transform: translateY(0) rotate(-4deg); }
          50% { transform: translateY(-5px) rotate(4deg); }
        }

        #encabezado-edusex .texto-edusex {
          position: relative;
          z-index: 1;
        }

        #encabezado-edusex h2 {
          margin: 0 0 7px;
          color: #8a4f94;
          font-family: "Baloo 2", "Quicksand", "Trebuchet MS", sans-serif;
          font-size: clamp(21px, 2.6vw, 31px);
          font-weight: 800;
          letter-spacing: 1px;
          text-shadow: 2px 2px 0 rgba(255, 255, 255, 0.9);
        }

        #encabezado-edusex p {
          display: inline-block;
          margin: 0;
          padding: 5px 14px;
          color: #86608f;
          background: rgba(255, 255, 255, 0.78);
          border: 2px solid #f3d9ef;
          border-radius: 999px;
          font-size: 13px;
          font-weight: 600;
          line-height: 1.5;
        }

        @media (prefers-reduced-motion: reduce) {
          #encabezado-edusex .simbolo-edusex { animation: none; }
        }

        @media (max-width: 760px) {
          #encabezado-edusex {
            min-height: 90px;
            margin-bottom: 20px;
            padding: 14px 66px 14px 12px;
            gap: 10px;
            border-radius: 22px;
          }

          #encabezado-edusex::before { display: none; }

          #encabezado-edusex .simbolo-edusex {
            width: 46px;
            height: 46px;
            font-size: 23px;
          }

          #encabezado-edusex h2 {
            font-size: 17px;
            letter-spacing: 0.3px;
          }

          #encabezado-edusex p {
            font-size: 11px;
            padding: 4px 10px;
          }

          #encabezado-edusex::after {
            right: 5px;
            font-size: 75px;
          }
        }
      `;

      document.head.appendChild(estiloEncabezado);
    }

    var encabezado = document.createElement("header");
    encabezado.id = "encabezado-edusex";

    var simbolo = document.createElement("div");
    simbolo.className = "simbolo-edusex";
    simbolo.textContent = "🌸";

    var texto = document.createElement("div");
    texto.className = "texto-edusex";

    var titulo = document.createElement("h2");
    titulo.textContent = "EDU-SEX VILLA VICTORIA";

    var subtitulo = document.createElement("p");
    subtitulo.textContent =
      "CECyTEM · Educación sexual, prevención y bienestar ♡";

    texto.appendChild(titulo);
    texto.appendChild(subtitulo);

    encabezado.appendChild(simbolo);
    encabezado.appendChild(texto);

    contenido.insertBefore(encabezado, contenido.firstChild);
  };

  // ===== MENÚS =====

  var MENU_USUARIO = [
    ["bienvenidausuario", "🏠 Inicio"],
    ["informacion", "ℹ️ Infórmate"],
    ["estadistica", "📊 Estadísticas"],
    ["datos_cifras", "🔢 Datos y cifras"],
    ["chatbot", "🤖 Chatbot"],
    ["centrosdeapoyo", "🏥 Centros de apoyo"],
    ["contactos", "📞 Contactos"],
    ["historial", "📜 Historial"],
    ["reseñas", "⭐ Reseñas"],
    ["verdadoreto", "🧠 Juegos"],
    ["ayuda", "❓ Ayuda"],
    ["configuracion", "⚙️ Configuración"],
    ["desarrolladoreseinfo", "👩‍💻 Desarrolladores"]
  ];

  var MENU_ADMIN = [
    ["bienvenidaadmin", "🏠 Inicio"],
    ["usuariosregistrados", "📋 Usuarios registrados"],
    ["estadistica", "📊 Estadísticas"],
    ["datosycifras", "🔢 Datos y cifras"],
    ["chatbot", "🤖 Chatbot"],
    ["historiadeusuarios", "📜 Historial de usuarios"],
    ["reseñasdeusuarios", "⭐ Reseñas de usuarios"],
    ["ayuda", "❓ Ayuda"],
    ["configuracion", "⚙️ Configuración"],
    ["desarrolladoreseinfo", "👩‍💻 Desarrolladores"]
  ];

  // ===== MENÚ LATERAL =====

  TP.menu = function () {

    var cont = document.getElementById("menu");
    var s = TP.sesion;

    if (!cont || !s) return;

    cargarFuentes();

    // Estilos base del menú y del logo.
    var estilo = document.createElement("style");

    estilo.textContent =
      "@media (min-width:761px){#menu{align-self:stretch;min-height:100vh;box-sizing:border-box}#menu .menu-interior{position:sticky;top:0;max-height:100vh;overflow-y:auto;box-sizing:border-box}}" +
      "#menu a.logo-caja{position:fixed;top:10px;right:14px;z-index:50;display:block;margin:0;padding:0;background:none;border-radius:50%;line-height:0;box-shadow:0 4px 12px rgba(150,100,170,.3)}" +
      "#menu a.logo-caja:hover{background:none;transform:rotate(-6deg) scale(1.05)}" +
      "#menu .logo-caja img{width:96px;height:96px;box-sizing:border-box;padding:4px;border-radius:50%;object-fit:contain;background:#fff;border:4px solid #f0cfe6;display:block}" +
      "@media (max-width:760px){#menu a.logo-caja{top:8px;right:8px}#menu .logo-caja img{width:56px;height:56px;border-width:3px}}";

    document.head.appendChild(estilo);

    // ===== ESTILOS CUTE DEL MENÚ =====

    if (!document.getElementById("estilo-cute-menu")) {

      var estiloCute = document.createElement("style");
      estiloCute.id = "estilo-cute-menu";

      estiloCute.textContent = `
        #menu {
          background:
            radial-gradient(circle at 12% 6%, rgba(255, 205, 230, 0.8) 0, transparent 34%),
            radial-gradient(circle at 92% 40%, rgba(220, 200, 252, 0.7) 0, transparent 38%),
            radial-gradient(circle at 10% 90%, rgba(255, 225, 240, 0.8) 0, transparent 36%),
            linear-gradient(180deg, #fff0f7 0%, #f6eeff 55%, #fff6fb 100%);
          border-right: 3px dashed #eac8ec;
          box-shadow: 4px 0 22px rgba(150, 100, 170, 0.14);
          padding: 0 14px !important;
          font-family: "Quicksand", "Trebuchet MS", "Segoe UI", sans-serif;
          position: relative;
        }

        #menu .menu-interior {
          padding: 14px 0 22px;
          scrollbar-width: thin;
          scrollbar-color: #e3b8ea transparent;
        }

        /* Título tipo etiqueta, arriba, a la par del encabezado */
        #menu .menu-interior::before {
          content: "🌷 EDU-SEX 🌷";
          display: block;
          text-align: center;
          color: #fff;
          font-family: "Baloo 2", "Quicksand", "Trebuchet MS", sans-serif;
          font-size: 21px;
          font-weight: 800;
          letter-spacing: 1.5px;
          padding: 12px 8px;
          margin: 0 0 14px;
          background: linear-gradient(120deg, #e58fbe, #b79ae6);
          border-radius: 24px;
          border: 3px solid #fff;
          box-shadow:
            0 0 0 2px #efc6e4,
            0 6px 14px rgba(163, 112, 178, 0.32);
          text-shadow: 0 2px 3px rgba(110, 60, 120, 0.4);
        }

        /* Mensaje final */
        #menu .menu-interior::after {
          content: "✨ Un espacio para aprender, cuidarte y resolver tus dudas ♡ ✨";
          display: block;
          text-align: center;
          color: #8f6c9a;
          font-size: 12px;
          font-weight: 600;
          line-height: 1.6;
          padding: 14px 12px;
          margin-top: 18px;
          background: rgba(255, 255, 255, 0.85);
          border-radius: 22px;
          border: 3px dotted #eccdee;
        }
                  /* Botones en forma de píldora */
        #menu .menu-interior > a {
          display: block;
          box-sizing: border-box;
          margin: 7px 0;
          padding: 10px 16px;
          border-radius: 999px;
          color: #7d5b8b;
          background: rgba(255, 255, 255, 0.9);
          border: 2px solid #f6e3f3;
          text-decoration: none;
          font-size: 13.5px;
          font-weight: 700;
          box-shadow: 0 2px 0 #efd5ee;
          transition: background 0.2s ease, transform 0.2s ease,
                      border-color 0.2s ease, box-shadow 0.2s ease;
        }

        #menu .menu-interior > a:hover,
        #menu .menu-interior > a:focus-visible {
          background: linear-gradient(110deg, #ffffff, #ffe6f3);
          border-color: #e5b0de;
          color: #a0458a;
          transform: translateX(5px);
          box-shadow: 0 4px 0 #ecc6e6, 0 8px 14px rgba(168, 119, 180, 0.18);
          outline: none;
        }

        #menu .menu-interior > a:active {
          transform: translateX(5px) translateY(2px);
          box-shadow: 0 1px 0 #ecc6e6;
        }

        /* Página actual */
        #menu .menu-interior > a.activo {
          background: linear-gradient(110deg, #f8c4dc, #d6c4f8);
          border-color: #fff;
          color: #5e3568;
          font-weight: 800;
          box-shadow: 0 0 0 2px #e8b8dd, 0 5px 12px rgba(158, 110, 172, 0.28);
        }

        #menu .menu-interior > a.activo::before {
          content: "♡ ";
          color: #c0397a;
        }

        #menu .menu-interior > a.activo::after {
          content: " ✦";
          color: #fff;
          text-shadow: 0 0 3px #b06fb5;
        }

        #menu > a.logo-caja {
          z-index: 50;
        }

        /* Scroll bonito */
        #menu .menu-interior::-webkit-scrollbar { width: 9px; }
        #menu .menu-interior::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #f0b6d6, #c7aaf0);
          border-radius: 10px;
          border: 2px solid #fff3fa;
        }
        #menu .menu-interior::-webkit-scrollbar-track { background: transparent; }

        @media (prefers-reduced-motion: reduce) {
          #menu .menu-interior > a { transition: none; }
        }

        @media (max-width: 760px) {
          #menu {
            width: 100%;
            height: auto !important;
            min-height: auto;
            padding: 0 12px !important;
            border-right: none;
            border-bottom: 3px dashed #eac8ec;
          }

          #menu .menu-interior {
            position: static;
            max-height: none;
            overflow: visible;
            padding: 12px 0 15px;
          }

          /* deja espacio para el logo fijo de la derecha */
          #menu .menu-interior::before {
            font-size: 16px;
            margin-right: 64px;
            padding: 11px 6px;
          }

          #menu .menu-interior > a {
            padding: 10px 14px;
            margin: 5px 0;
          }

          #menu .menu-interior::after {
            margin-top: 10px;
          }
        }
      `;

      document.head.appendChild(estiloCute);
    }

    // Logo de la pestaña del navegador.
    if (!document.querySelector('link[rel~="icon"]')) {
      var icono = document.createElement("link");
      icono.rel = "icon";
      icono.href = LOGO;
      document.head.appendChild(icono);
    }

    var items = enAdmin ? MENU_ADMIN : MENU_USUARIO;

    var actual = decodeURIComponent(
      location.pathname.split("/").pop()
    ).replace(".html", "");

    var logoCaja = document.createElement("a");
    logoCaja.className = "logo-caja";
    logoCaja.href = PORTADA;
    logoCaja.title = "Ir a la página principal";

    var logo = document.createElement("img");
    logo.src = LOGO;
    logo.alt = "Logo del plantel";

    logo.addEventListener("error", function () {
      logoCaja.remove();
    });

    logoCaja.appendChild(logo);

    // Construye el menú lateral.
    var interior = document.createElement("div");
    interior.className = "menu-interior";

    cont.replaceChildren(logoCaja, interior);

    items.forEach(function (it) {

      if (s.invitado && it[0] === "configuracion") return;

      var a = document.createElement("a");
      a.href = encodeURI(it[0] + ".html");
      a.textContent = it[1];

      if (it[0] === actual) {
        a.className = "activo";
      }

      interior.appendChild(a);
    });

    var portada = document.createElement("a");
    portada.href = PORTADA;
    portada.textContent = "🌸 Página principal";
    interior.appendChild(portada);

    if (!SIN_LOGIN) {
      var salir = document.createElement("a");
      salir.href = "cerrarsesion.html";
      salir.textContent = "🚪 Cerrar sesión";
      interior.appendChild(salir);
    }

    // Añade el encabezado común a todas las páginas con <main>.
    TP.encabezado();
  };

})();