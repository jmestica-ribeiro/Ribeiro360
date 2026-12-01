# Esquema de Base de Datos (Compacto)

*Índice de tablas y columnas principales para referencia rápida del Agente. Este archivo ahorra un 75% de tokens vs JSON.*

### profiles
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| full_name | string | | Nombre completo |
| email | string | | Correo corporativo |
| avatar_url | string | | |
| job_title | string | | Puesto |
| department | string | | Departamento / Gerencia |
| office_location | string | | Sitio / Sede |

### nav_config
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| key | string | text | PK — clave del ítem (explorar, cursos, sgi, etc.) |
| visible | boolean | | Si false, el ítem se oculta del sidebar para todos |

### portales_config
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| departamento | string | text | PK — nombre exacto del departamento |
| publico | boolean | | Si true, visible para todos los empleados |
| usuarios_ids | array | uuid[] | Usuarios habilitados además del área (si es privado) |

### notif_config
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| key | string | text | PK — `sgi_documento_publicado` \| `sgi_circuito_aprobacion` |
| enabled | boolean | | Interruptor general |
| opciones | object | jsonb | Publicado: email, campana, nuevos, revisiones, excluir_confidenciales, email_obligatoria, mensaje_extra · Circuito: revisor_departamento, revisores_ids, alertas{…}, recordatorio_dias |
| updated_by | string | uuid | Admin que lo modificó |

### sgi_categorias
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| nombre | string | | |
| icono | string | | Lucide Icon name |
| orden | integer | | Orden de jerarquía |
| parent_id | string | uuid | Para árbol de carpetas |

### sgi_documentos
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| codigo | string | | Ej: POE-RRHH-01 |
| nombre | string | | |
| categoria_id | string | uuid | |
| activo | boolean | | |
| lectura_obligatoria | boolean | | Si true, todos deben leer y confirmar la versión vigente |

### sgi_versiones
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| documento_id | string | uuid | |
| numero_version | string | | |
| vigente | boolean | | Solo una activa |
| archivo_url | string | | Path en Storage |
| notificado_at | string | timestamptz | Cuándo se envió el email masivo de publicación (evita duplicados) |
| estado_aprobacion | string | | en_revision, pendiente_aprobacion, aprobado, rechazado |
| estado_desde | string | timestamptz | Desde cuándo está en la etapa actual (trigger) |
| recordatorio_at | string | timestamptz | Último recordatorio de pendiente enviado |
| lectura_notificada_at | string | timestamptz | Cuándo se envió el email de lectura obligatoria |

### sgi_lecturas
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| version_id | string | uuid | PK (con user_id) — FK sgi_versiones |
| user_id | string | uuid | PK — FK profiles |
| documento_id | string | uuid | FK sgi_documentos |
| leido_at | string | timestamptz | Confirmación de lectura |

### nc_hallazgos
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| numero | string | | NC-2026-001 |
| tipo | string | enum | NC, OBS, OM, Fortaleza |
| estado | string | enum | abierto, proceso, cerrado |
| gerencia | string | | Area responsable |
| descripcion | string | | |

### nc_acciones
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| hallazgo_id | string | uuid | |
| descripcion | string | | |
| responsable_id | string | uuid | |
| estado | string | | pendiente, cerrada |
| avance | integer | | 0-100 |

### cursos
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| nombre | string | | |
| descripcion | string | | |
| imagen_url | string | | Portada |
| activo | boolean | | |

### cursos_modulos
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| curso_id | string | uuid | |
| orden | integer | | |
| contenido | string | json | Bloques de contenido |


### cheq_items
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| tipo_equipo | string | text | topadora, cargadora, retropala, excavadora, motoniveladora, vibro_compactador, perforadora_rotativa, camioneta, camion, control_equipo_enganchado |
| nombre | string | text | Descripción del ítem de verificación |
| orden | integer | | Orden de aparición en el formulario |
| activo | boolean | | Si false, no aparece en nuevos checklists |
| requiere_texto | boolean | | Si true, el formulario exige un texto libre (columna `observacion` de `cheq_respuestas`) para completar el ítem |
| seccion | string | text | Opcional. Título de sección para agrupar ítems en formulario, detalle y PDF (null = sin sección) |

### cheq_checklists
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| tipo_equipo | string | text | Tipo de equipo |
| fecha | string | date | Fecha del control |
| lugar | string | | Lugar de operación |
| dominio | string | | Patente / dominio del vehículo |
| interno_nro | string | | Número interno del equipo |
| marca | string | | |
| modelo | string | | |
| km_hrs | string | | Kilómetros u horas del equipo |
| operador_id | string | uuid | FK profiles |

### cheq_respuestas
| Columna | Tipo | Formato | Info |
|:---|:---|:---|:---|
| id | string | uuid | PK |
| checklist_id | string | uuid | FK cheq_checklists |
| item_id | string | uuid | FK cheq_items |
| estado | string | enum | bien, regular, mal |
| observacion | string | | Comentario opcional |
