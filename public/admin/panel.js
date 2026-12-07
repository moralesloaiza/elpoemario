// Personalizaciones del panel Decap de El Poemario.
// Se carga después de decap-cms.js, que expone CMS, h y createClass.
(function () {
  'use strict';

  // ── Traductor: casilla «Es una traducción» + selector de autor ──────────
  // Decap no muestra u oculta campos según otro campo. Este control envuelve
  // el selector de relación estándar: mientras la casilla está desmarcada no
  // se muestra y el campo `traductor` queda vacío. No añade campos al archivo.
  var relacion = CMS.getWidget('relation');

  // El control de relación de Decap solo se repinta cuando cambian ciertas
  // props; si sus opciones iniciales llegan de la caché (porque el campo Autor
  // ya consultó la misma colección), no muestra el nombre del traductor ya
  // guardado. Esta subclase se repinta siempre, que es barato.
  class RelacionTraductor extends relacion.control {
    shouldComponentUpdate() {
      return true;
    }
  }

  var TraductorControl = createClass({
    // El valor llega después del primer render al abrir un poema existente,
    // así que la casilla se deriva del valor y de lo que marque el usuario.
    getInitialState: function () {
      return { marcada: false };
    },
    alternar: function (e) {
      var marcado = e.target.checked;
      this.setState({ marcada: marcado });
      if (!marcado) this.props.onChange('');
    },
    render: function () {
      var props = this.props;
      var esTraduccion = this.state.marcada || !!props.value;
      return h(
        'div',
        null,
        h(
          'label',
          {
            className: props.classNameWrapper,
            style: { display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' },
          },
          h('input', {
            type: 'checkbox',
            checked: esTraduccion,
            onChange: this.alternar,
            style: { width: '18px', height: '18px', margin: 0 },
          }),
          'Es una traducción'
        ),
        esTraduccion
          ? h('div', { style: { marginTop: '12px' } }, h(RelacionTraductor, props))
          : null
      );
    },
  });

  CMS.registerWidget('traductor', TraductorControl, relacion.preview);
})();

// ── Vista previa ────────────────────────────────────────────────────────────
// La vista previa no imita el diseño: carga la página REAL del sitio (la del
// propio poema si ya está publicado; si no, una de referencia) dentro de un
// marco del ancho del dispositivo elegido, y sustituye en ella los textos, la
// ilustración y el foco por lo que hay en el formulario. Así hereda los estilos,
// las fuentes y los saltos de diseño del sitio sin copiarlos, y sigue al día
// cuando cambia el diseño. Si cambian las clases de las plantillas
// (hero-titulo, poema-ficha, nota-curador…), hay que ajustar los selectores de
// abajo.
(function () {
  'use strict';

  var ORIGEN = window.location.origin;

  var DISPOSITIVOS = [
    { id: 'escritorio', nombre: 'Escritorio', ancho: 1440, alto: 900 },
    { id: 'tableta', nombre: 'Tableta', ancho: 820, alto: 1180 },
    { id: 'movil', nombre: 'Móvil', ancho: 390, alto: 844 },
  ];

  // Foco por defecto cuando el campo está vacío (ver HeroInmersivo.astro y
  // FOCO_RETRATO en src/consts.ts).
  var FOCO_POR_DEFECTO = { poemas: 8, entradas: 8, autores: 15 };

  // Páginas de referencia para piezas aún no publicadas. Si alguna dejara de
  // existir, se toma la primera ficha del listado.
  var REFERENCIA = {
    poemas: { pagina: '/poemas/azul/', listado: '/poemas/' },
    entradas: { pagina: '/entradas/caminante-no-hay-camino-machado-serrat/', listado: '/entradas/' },
    autores: { pagina: '/autores/ruben-dario/', listado: '/autores/' },
  };

  // ── Utilidades ──────────────────────────────────────────────────────────
  var cachePaginas = {};

  function traerPagina(ruta) {
    if (!cachePaginas[ruta]) {
      cachePaginas[ruta] = fetch(ORIGEN + ruta, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error(r.status + ' ' + ruta);
        return r.text();
      });
      cachePaginas[ruta].catch(function () {
        delete cachePaginas[ruta];
      });
    }
    return cachePaginas[ruta];
  }

  function primeraFicha(coleccion) {
    var listado = REFERENCIA[coleccion].listado;
    return traerPagina(listado).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var patron = new RegExp('^' + listado + '[^/]+/$');
      var enlaces = doc.querySelectorAll('a[href]');
      for (var i = 0; i < enlaces.length; i++) {
        var href = enlaces[i].getAttribute('href');
        if (patron.test(href)) return traerPagina(href);
      }
      throw new Error('Sin fichas en ' + listado);
    });
  }

  // Página propia → página de referencia → primera ficha del listado.
  function traerPlantilla(coleccion, slug) {
    var propia = slug ? traerPagina('/' + coleccion + '/' + slug + '/') : Promise.reject();
    return propia
      .catch(function () {
        return traerPagina(REFERENCIA[coleccion].pagina);
      })
      .catch(function () {
        return primeraFicha(coleccion);
      });
  }

  // Deja la página lista para pintarse en un marco: sin scripts (no queremos
  // que registre el service worker ni abra el buscador), con <base> para las
  // rutas relativas, con el tema elegido y sin el botón de editar.
  function prepararDocumento(html, tema) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, noscript, link[rel="manifest"], link[rel="preload"][as="script"]').forEach(function (n) {
      n.remove();
    });
    var base = doc.createElement('base');
    base.href = ORIGEN + '/';
    base.target = '_blank';
    doc.head.insertBefore(base, doc.head.firstChild);
    var estilo = doc.createElement('style');
    estilo.textContent = '.icono-editar{display:none!important}';
    doc.head.appendChild(estilo);
    if (tema === 'dia') doc.documentElement.setAttribute('data-theme', 'day');
    else doc.documentElement.removeAttribute('data-theme');
    return '<!doctype html>' + doc.documentElement.outerHTML;
  }

  function escapar(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Markdown mínimo con las mismas reglas que el sitio para versos y notas:
  // salto de línea = <br> (remark-breaks), línea en blanco = bloque nuevo,
  // encabezados, citas, listas, cursiva, negrita y enlaces.
  function enLinea(s) {
    return escapar(s)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/(^|[^_\w])_([^_\n]+)_/g, '$1<em>$2</em>');
  }

  function markdown(texto) {
    if (!texto) return '';
    var bloques = String(texto).replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
    return bloques
      .map(function (b) {
        var lineas = b.split('\n');
        var h = /^(#{1,6})\s+(.*)$/.exec(b.trim());
        if (h && lineas.length === 1) return '<h' + h[1].length + '>' + enLinea(h[2]) + '</h' + h[1].length + '>';
        if (lineas.every(function (l) { return /^\s*>/.test(l); })) {
          return '<blockquote>' + markdown(lineas.map(function (l) { return l.replace(/^\s*>\s?/, ''); }).join('\n')) + '</blockquote>';
        }
        if (lineas.every(function (l) { return /^\s*[-*+]\s+/.test(l); })) {
          return '<ul>' + lineas.map(function (l) { return '<li>' + enLinea(l.replace(/^\s*[-*+]\s+/, '')) + '</li>'; }).join('') + '</ul>';
        }
        if (lineas.every(function (l) { return /^\s*\d+[.)]\s+/.test(l); })) {
          return '<ol>' + lineas.map(function (l) { return '<li>' + enLinea(l.replace(/^\s*\d+[.)]\s+/, '')) + '</li>'; }).join('') + '</ol>';
        }
        return '<p>' + lineas.map(enLinea).join('<br>\n') + '</p>';
      })
      .join('\n');
  }

  function fechaLarga(valor) {
    if (!valor) return '';
    var d = valor instanceof Date ? valor : new Date(String(valor).slice(0, 10) + 'T00:00:00Z');
    if (isNaN(d)) return '';
    return d.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  }

  function romano(n) {
    var tabla = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    var r = '';
    tabla.forEach(function (t) {
      while (n >= t[0]) { r += t[1]; n -= t[0]; }
    });
    return r;
  }

  // Mismo cálculo que sigloDeAutor() en src/utils/taxonomia.ts.
  function sigloDeAutor(a) {
    if (!a) return null;
    if (a.siglo >= 1) return a.siglo;
    if (!(a.nacimiento >= 1)) return null;
    var muerte = a.muerte >= 1 ? a.muerte : Infinity;
    return Math.ceil(Math.min(a.nacimiento + 30, muerte) / 100);
  }

  // Nombres visibles de formas, movimientos, temas y motivos, leídos de la
  // colección Vocabulario (src/data/vocabulario/*.json).
  var vocabulario = null;

  function cargarVocabulario(props) {
    if (!vocabulario) {
      vocabulario = Promise.all(
        ['tipos', 'movimientos', 'temas', 'motivos'].map(function (archivo) {
          return props.getCollection('vocabulario', archivo).then(
            function (e) {
              var d = e && e.get('data');
              d = d && d.toJS ? d.toJS() : d;
              var mapa = {};
              ((d && d.valores) || []).forEach(function (v) { mapa[v.slug] = v.nombre; });
              return mapa;
            },
            function () { return {}; }
          );
        })
      ).then(function (r) {
        return { tipo: r[0], movimiento: r[1], temas: r[2], motivos: r[3] };
      });
    }
    return vocabulario;
  }

  // Sin vocabulario cargado, el slug con mayúscula inicial.
  function nombreDe(mapa, slug) {
    if (!slug) return '';
    if (mapa && mapa[slug]) return mapa[slug];
    var t = String(slug).replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // Datos del autor elegido en un campo de relación: Decap los guarda en
  // fieldsMetaData al elegirlo o al abrir la pieza.
  function datosRelacion(props, campo, coleccion, slug) {
    if (!slug || !props.fieldsMetaData) return null;
    var d = props.fieldsMetaData.getIn([campo, coleccion, slug]);
    return d && d.toJS ? d.toJS() : d || null;
  }

  function urlImagen(props, ruta) {
    if (!ruta) return '';
    var a = props.getAsset(ruta);
    return a ? String(a.url || a.toString() || '') : '';
  }

  // Crea un elemento con los atributos data-astro-cid-* de otro, para que le
  // apliquen los estilos con ámbito de su componente.
  function crearComo(doc, tag, clase, modelo) {
    var el = doc.createElement(tag);
    if (clase) el.className = clase;
    if (modelo) {
      Array.prototype.forEach.call(modelo.attributes, function (at) {
        if (at.name.indexOf('data-astro-cid-') === 0) el.setAttribute(at.name, '');
      });
    }
    return el;
  }

  function texto(el, valor) {
    if (el) el.textContent = valor;
  }

  function pintarIlustracion(doc, props, campo, foco) {
    var img = doc.querySelector('.hi-img');
    if (!img) return;
    var url = urlImagen(props, props.entry.getIn(['data', campo]));
    if (url) {
      if (img.getAttribute('data-vp-src') !== url) {
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.src = url;
        img.setAttribute('data-vp-src', url);
      }
      img.style.visibility = '';
    } else {
      img.style.visibility = 'hidden';
    }
    img.style.setProperty('--hi-obj-pos', 'center ' + foco + '%');
  }

  function focoDe(props, coleccion) {
    var f = props.entry.getIn(['data', 'foco']);
    return f === '' || f === null || f === undefined || isNaN(Number(f)) ? FOCO_POR_DEFECTO[coleccion] : Number(f);
  }

  // ── Poemas ──────────────────────────────────────────────────────────────
  function aplicarPoema(doc, props, vocab) {
    var d = props.entry.get('data').toJS();
    vocab = vocab || {};
    var autor = datosRelacion(props, 'autor', 'autores', d.autor);
    var traductor = datosRelacion(props, 'traductor', 'autores', d.traductor);

    var nombreAutor = autor && autor.nombre;
    var enlaceAutor = doc.querySelector('.hero-byline a') || doc.querySelector('.poema-autor a');
    if (!nombreAutor && enlaceAutor && enlaceAutor.getAttribute('href') === '/autores/' + d.autor + '/') {
      nombreAutor = enlaceAutor.textContent;
    }
    nombreAutor = nombreAutor || d.autor || '';

    pintarIlustracion(doc, props, 'ilustracion', focoDe(props, 'poemas'));
    texto(doc.querySelector('.hero-eyebrow') || doc.querySelector('.poema-kicker'), nombreDe(vocab.tipo, d.tipo));
    texto(doc.querySelector('.hero-titulo') || doc.querySelector('.poema-titulo'), d.titulo || '');
    texto(enlaceAutor, nombreAutor);

    // Traducción
    var bloque = doc.querySelector('.hi-bloque');
    var lede = bloque && bloque.querySelector('.hero-lede');
    if (bloque) {
      if (d.traductor) {
        if (!lede) {
          lede = crearComo(doc, 'p', 'hero-lede', bloque.querySelector('.hero-titulo'));
          bloque.appendChild(lede);
        }
        lede.innerHTML = 'Traducción de <a>' + escapar((traductor && traductor.nombre) || d.traductor) + '</a>';
      } else if (lede) {
        lede.remove();
      }
    }

    // Ficha: Forma · Movimiento · Siglo · País
    var celdas = doc.querySelectorAll('.poema-ficha .ficha-valor');
    var siglo = sigloDeAutor(autor);
    var valores = [
      nombreDe(vocab.tipo, d.tipo),
      nombreDe(vocab.movimiento, d.movimiento),
      siglo ? romano(siglo) : autor ? null : undefined,
      autor ? autor.nacionalidad || null : undefined,
    ];
    valores.forEach(function (v, i) {
      if (celdas[i] && v !== undefined) celdas[i].textContent = v || '—';
    });

    // Pódcast: solo se puede quitar; si la plantilla no lo trae, no se inventa.
    var spotify = doc.querySelector('.spotify-embed');
    if (spotify) spotify.style.display = d.spotify_url ? '' : 'none';

    // Versos
    var prosa = doc.querySelector('.poema .prose');
    if (prosa) {
      prosa.classList.toggle('prose--verso', d.tipo !== 'prosa-poetica');
      prosa.innerHTML = markdown(d.body);
    }

    // Nota y crédito
    var articulo = doc.querySelector('article.poema');
    var esDirector = autor && autor.tipo === 'director';
    var curador = d.curador || 'Don Alejandro';
    var nota = doc.querySelector('.nota-curador');
    if (d.nota_curador && articulo) {
      if (!nota) {
        nota = crearComo(doc, 'aside', 'nota-curador', articulo);
        nota.appendChild(crearComo(doc, 'p', 'nota-curador-rotulo', articulo));
        nota.appendChild(crearComo(doc, 'div', 'nota-curador-texto', articulo));
        var tras = doc.querySelector('.poema .divisor');
        if (tras) tras.after(nota);
        else articulo.appendChild(nota);
      }
      texto(nota.querySelector('.nota-curador-rotulo'), esDirector ? 'Nota del autor' : 'Nota de ' + curador);
      nota.querySelector('.nota-curador-texto').innerHTML = markdown(d.nota_curador);
    } else if (nota) {
      nota.remove();
    }

    var chips = (d.temas || []).map(function (t) { return nombreDe(vocab.temas, t); })
      .concat((d.motivos || []).map(function (m) { return nombreDe(vocab.motivos, m); }));
    var navChips = doc.querySelector('.poema-chips');
    if (chips.length && articulo) {
      if (!navChips) {
        navChips = crearComo(doc, 'nav', 'poema-chips', articulo);
        var ancla = doc.querySelector('.nota-curador') || doc.querySelector('.poema .divisor');
        if (ancla) ancla.after(navChips);
      }
      navChips.innerHTML = '';
      chips.forEach(function (c) {
        var a = crearComo(doc, 'a', 'poema-chip', articulo);
        a.textContent = c;
        navChips.appendChild(a);
      });
    } else if (navChips) {
      navChips.remove();
    }

    var credito = doc.querySelector('.poema-credito');
    var cierre = doc.querySelector('.poema-cierre');
    if (!esDirector && cierre) {
      if (!credito) {
        credito = crearComo(doc, 'p', 'poema-credito', cierre);
        var fechaEl = cierre.querySelector('.poema-fecha');
        cierre.insertBefore(credito, fechaEl);
      }
      credito.textContent = (d.nota_curador ? 'Selección y nota de ' : 'Selección de ') + curador + '.';
    } else if (credito) {
      credito.remove();
    }

    var fecha = doc.querySelector('.poema-fecha');
    if (fecha) {
      fecha.textContent =
        'Publicado el ' + fechaLarga(d.fecha) + (d.fecha_actualizada ? ' · Actualizado el ' + fechaLarga(d.fecha_actualizada) : '');
    }
  }

  // ── Entradas ────────────────────────────────────────────────────────────
  function aplicarEntrada(doc, props) {
    var d = props.entry.get('data').toJS();
    pintarIlustracion(doc, props, 'ilustracion', focoDe(props, 'entradas'));
    var esCarta = d.tipo === 'correspondencia';
    var eyebrow = doc.querySelector('.hero-eyebrow');
    if (eyebrow) {
      eyebrow.innerHTML =
        escapar(fechaLarga(d.fecha)) + '<span class="kicker-sep"> · </span>' + (esCarta ? 'Carta' : 'Bitácora');
    }
    texto(doc.querySelector('.hero-titulo') || doc.querySelector('article h1'), d.titulo || '');
    var lede = doc.querySelector('.hi-bloque .hero-lede');
    texto(lede, 'por ' + (d.curador || ''));
    var prosa = doc.querySelector('article .prose');
    if (prosa) prosa.innerHTML = markdown(d.body);
    var spotify = doc.querySelector('.spotify-embed');
    if (spotify) spotify.style.display = d.spotify_url ? '' : 'none';
  }

  // ── Autores ─────────────────────────────────────────────────────────────
  function aplicarAutor(doc, props) {
    var d = props.entry.get('data').toJS();
    pintarIlustracion(doc, props, 'imagen', focoDe(props, 'autores'));
    texto(doc.querySelector('.autor-hero-nombre') || doc.querySelector('article h1'), d.nombre || '');
    var lugar = doc.querySelector('.autor-hero-lugar');
    if (lugar) {
      var l = [d.lugar_nacimiento].filter(Boolean).join('');
      lugar.textContent = l;
      lugar.style.display = l ? '' : 'none';
    }
    var meta = doc.querySelector('.autor-hero-meta');
    if (meta) {
      var anios = d.nacimiento ? d.nacimiento + (d.muerte ? '–' + d.muerte : '') : '';
      meta.innerHTML = [escapar(anios), d.nacionalidad ? '<a>' + escapar(d.nacionalidad) + '</a>' : '']
        .filter(Boolean)
        .join('  ·  ');
    }
    var bio = doc.querySelector('.autor-bio');
    if (bio) bio.innerHTML = markdown(d.body);
  }

  var APLICAR = { poemas: aplicarPoema, entradas: aplicarEntrada, autores: aplicarAutor };

  // ── Componente ──────────────────────────────────────────────────────────
  var preferencias = { dispositivo: 'escritorio', tema: 'noche' };

  var estilos = {
    barra: {
      position: 'sticky', top: 0, zIndex: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px',
      padding: '8px 64px 8px 10px', background: '#f5f5f7', borderBottom: '1px solid #dfdfe3',
      font: '13px/1.2 system-ui, -apple-system, Segoe UI, sans-serif', color: '#313d3e',
    },
    boton: function (activo) {
      return {
        padding: '6px 10px', borderRadius: '5px', cursor: 'pointer', font: 'inherit',
        border: '1px solid ' + (activo ? '#3a69c7' : '#dfdfe3'),
        background: activo ? '#e8f0fe' : '#fff', color: activo ? '#3a69c7' : '#313d3e',
      };
    },
    separador: { width: '1px', height: '20px', background: '#dfdfe3', margin: '0 4px' },
    nota: { marginLeft: 'auto', color: '#798291' },
    lienzo: { padding: '12px', background: '#e3e5ea', minHeight: '100vh', boxSizing: 'border-box' },
    aviso: { padding: '24px', font: '14px/1.5 system-ui, sans-serif', color: '#798291' },
  };

  function crearVistaPrevia(coleccion) {
    return createClass({
      getInitialState: function () {
        return {
          dispositivo: preferencias.dispositivo,
          tema: preferencias.tema,
          html: null,
          error: null,
          anchoDisponible: 0,
        };
      },

      componentDidMount: function () {
        var self = this;
        var slug = this.props.entry.get('newRecord') ? null : this.props.entry.get('slug');
        if (coleccion === 'poemas') {
          cargarVocabulario(this.props).then(function (v) { self.setState({ vocab: v }); });
        }
        traerPlantilla(coleccion, slug).then(
          function (html) { self.setState({ html: html }); },
          function () { self.setState({ error: 'No se pudo cargar una página del sitio para la vista previa.' }); }
        );
        this.medir = function () {
          if (self.lienzo) self.setState({ anchoDisponible: self.lienzo.clientWidth - 24 });
        };
        var win = this.lienzo && this.lienzo.ownerDocument.defaultView;
        if (win) win.addEventListener('resize', this.medir);
        this.medir();
      },

      componentWillUnmount: function () {
        var win = this.lienzo && this.lienzo.ownerDocument.defaultView;
        if (win) win.removeEventListener('resize', this.medir);
      },

      componentDidUpdate: function (prevProps, prevState) {
        if (!this.state.html) return;
        if (prevState.html !== this.state.html || prevState.tema !== this.state.tema) {
          this.cargarMarco();
        } else {
          this.pintar();
        }
      },

      cargarMarco: function () {
        var marco = this.marco;
        if (!marco) return;
        var self = this;
        marco.onload = function () { self.pintar(); };
        marco.srcdoc = prepararDocumento(this.state.html, this.state.tema);
      },

      pintar: function () {
        var doc = this.marco && this.marco.contentDocument;
        if (!doc || !doc.body || !doc.querySelector('main')) return;
        try {
          APLICAR[coleccion](doc, this.props, this.state.vocab);
        } catch (e) {
          console.error('Vista previa:', e);
        }
      },

      elegir: function (cambios) {
        Object.assign(preferencias, cambios);
        this.setState(cambios);
      },

      render: function () {
        var self = this;
        var disp = DISPOSITIVOS.filter(function (x) { return x.id === self.state.dispositivo; })[0];
        var escala = this.state.anchoDisponible ? Math.min(1, this.state.anchoDisponible / disp.ancho) : 1;

        var barra = h(
          'div',
          { style: estilos.barra },
          DISPOSITIVOS.map(function (x) {
            return h('button', {
              key: x.id, type: 'button', style: estilos.boton(x.id === disp.id),
              onClick: function () { self.elegir({ dispositivo: x.id }); },
            }, x.nombre);
          }),
          h('span', { style: estilos.separador }),
          h('button', { type: 'button', style: estilos.boton(this.state.tema === 'noche'), onClick: function () { self.elegir({ tema: 'noche' }); } }, 'Noche'),
          h('button', { type: 'button', style: estilos.boton(this.state.tema === 'dia'), onClick: function () { self.elegir({ tema: 'dia' }); } }, 'Día'),
          h('span', { style: estilos.nota }, disp.ancho + ' × ' + disp.alto + (escala < 1 ? ' · ' + Math.round(escala * 100) + ' %' : ''))
        );

        var contenido;
        if (this.state.error) {
          contenido = h('p', { style: estilos.aviso }, this.state.error);
        } else if (!this.state.html) {
          contenido = h('p', { style: estilos.aviso }, 'Cargando la vista previa…');
        } else {
          contenido = h(
            'div',
            { style: { width: disp.ancho * escala + 'px', height: disp.alto * escala + 'px', margin: '0 auto', overflow: 'hidden', boxShadow: '0 2px 12px rgba(0,0,0,.18)', borderRadius: disp.id === 'escritorio' ? '4px' : '18px' } },
            h('iframe', {
              ref: function (el) { self.marco = el; },
              title: 'Vista previa',
              style: { width: disp.ancho + 'px', height: disp.alto + 'px', border: 0, transform: 'scale(' + escala + ')', transformOrigin: '0 0', background: '#141b28' },
            })
          );
        }

        return h('div', null, barra, h('div', { ref: function (el) { self.lienzo = el; }, style: estilos.lienzo }, contenido));
      },
    });
  }

  ['poemas', 'entradas', 'autores'].forEach(function (c) {
    CMS.registerPreviewTemplate(c, crearVistaPrevia(c));
  });
})();
