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
