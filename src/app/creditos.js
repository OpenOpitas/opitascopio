/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Quién hace Opitascopio. Lo que se escriba aquí aparece en la app, en «Acerca de».
   Para sumar a alguien: una línea en «personas» y otra en AUTORES.md. */
Opitascopio.creditos = {
  nombre: 'Opitascopio',
  version: '1.1.2',
  sello: '', // al publicar la página se pone aquí el código exacto de esa publicación
  get versionExacta() { return this.sello ? `${this.version} (${this.sello})` : this.version; },
  comunidad: 'OpenOpitas',
  lema: 'Comunidad abierta de investigación y desarrollo de código abierto',
  enlace: 'https://github.com/openopitas/opitascopio',
  pagina: 'https://openopitas.github.io/opitascopio/',
  licencia: 'Apache 2.0',
  firma: 'Hecho con Opitascopio, de OpenOpitas',
  personas: [
    // { nombre: 'Tu nombre', aporte: 'Qué hiciste', enlaces: { GitHub: 'https://github.com/tu-usuario' } },
    { nombre: 'Alejandro Solano Rivas', aporte: 'Co-autor y Líder de Desarrollo' },
    {
      nombre: 'Juan Esteban Cabezas Parra',
      aporte: 'Autor y Tester',
      enlaces: {
        LinkedIn: 'https://www.linkedin.com/in/juan-esteban-cabezas-parra-96114a342/',
        Instagram: 'https://www.instagram.com/juanes.cabezas/',
      },
    },
    { nombre: 'Juan Camilo Álvarez Cárdenas', aporte: 'Marketing y Desarrollo' },
    { nombre: 'Luis Felipe Saldarriaga Chavarro', aporte: 'Marketing y Desarrollo' },
  ],
};
