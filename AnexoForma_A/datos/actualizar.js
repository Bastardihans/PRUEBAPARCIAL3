const origen = db.getSiblingDB("contentflow");
const nombreDestino = "contentflow_analitica";
const destino = db.getSiblingDB(nombreDestino);

function crearColeccion(nombreOrigen, nombreColeccion, etapas) {
  origen.getCollection(nombreOrigen)
    .aggregate([
      ...etapas,
      { $out: { db: nombreDestino, coll: nombreColeccion } }
    ])
    .toArray();

  print(
    nombreColeccion + ": " +
    destino.getCollection(nombreColeccion).countDocuments() +
    " documentos"
  );
}

crearColeccion("publicaciones", "interacciones_publicacion", [
  {
    $set: {
      fecha_publicacion: { $toDate: "$fecha_publicacion" }
    }
  },
  {
    $lookup: {
      from: "reacciones_limpias",
      localField: "_id",
      foreignField: "publicacion_id",
      as: "_reacciones"
    }
  },
  {
    $lookup: {
      from: "comentarios",
      localField: "_id",
      foreignField: "publicacion_id",
      pipeline: [
        {
          $match: {
            $expr: {
              $ne: [
                { $trim: { input: { $ifNull: ["$comentario", ""] } } },
                ""
              ]
            }
          }
        }
      ],
      as: "_comentarios"
    }
  },
  {
    $set: {
      hora: { $hour: "$fecha_publicacion" },
      reacciones: { $size: "$_reacciones" },
      comentarios: { $size: "$_comentarios" }
    }
  },
  {
    $set: {
      interacciones: { $add: ["$reacciones", "$comentarios"] }
    }
  },
  {
    $project: {
      _id: 1,
      categoria: 1,
      tipo: 1,
      fecha_publicacion: 1,
      hora: 1,
      reacciones: 1,
      comentarios: 1,
      interacciones: 1
    }
  }
]);

crearColeccion("usuarios", "actividad_usuario", [
  {
    $lookup: {
      from: "publicaciones",
      pipeline: [
        {
          $group: {
            _id: "$usuario_id",
            cantidad: { $sum: 1 }
          }
        }
      ],
      localField: "_id",
      foreignField: "usuario_id",
      as: "_publicaciones"
    }
  },
  {
    $lookup: {
      from: "reacciones_limpias",
      pipeline: [
        {
          $group: {
            _id: "$usuario_id",
            cantidad: { $sum: 1 }
          }
        }
      ],
      localField: "_id",
      foreignField: "usuario_id",
      as: "_reacciones"
    }
  },
  {
    $lookup: {
      from: "comentarios",
      localField: "_id",
      foreignField: "usuario_id",
      pipeline: [
        {
          $match: {
            $expr: {
              $ne: [
                { $trim: { input: { $ifNull: ["$comentario", ""] } } },
                ""
              ]
            }
          }
        },
        {
          $group: {
            _id: "$usuario_id",
            cantidad: { $sum: 1 }
          }
        }
      ],
      as: "_comentarios"
    }
  },
  {
    $set: {
      pais: {
        $let: {
          vars: {
            p: {
              $toLower: {
                $trim: { input: { $ifNull: ["$pais", ""] } }
              }
            }
          },
          in: {
            $cond: [
              { $eq: ["$$p", ""] },
              "",
              {
                $concat: [
                  { $toUpper: { $substrCP: ["$$p", 0, 1] } },
                  { $substrCP: ["$$p", 1, { $strLenCP: "$$p" }] }
                ]
              }
            ]
          }
        }
      },
      interacciones: {
        $add: [
          { $ifNull: [{ $arrayElemAt: ["$_publicaciones.cantidad", 0] }, 0] },
          { $ifNull: [{ $arrayElemAt: ["$_reacciones.cantidad", 0] }, 0] },
          { $ifNull: [{ $arrayElemAt: ["$_comentarios.cantidad", 0] }, 0] }
        ]
      }
    }
  },
  {
    $set: {
      segmento: {
        $switch: {
          branches: [
            { case: { $eq: ["$interacciones", 0] }, then: "Inactivo" },
            { case: { $gte: ["$interacciones", 40] }, then: "Alto" },
            { case: { $gte: ["$interacciones", 10] }, then: "Medio" }
          ],
          default: "Bajo"
        }
      }
    }
  },
  {
    $project: {
      _id: 1,
      nombre: 1,
      pais: 1,
      dispositivo: 1,
      interacciones: 1,
      segmento: 1
    }
  }
]);

crearColeccion("campanas", "cumplimiento_campanas", [
  {
    $lookup: {
      from: "reacciones_limpias",
      let: {
        publicaciones: { $ifNull: ["$publicaciones_asociadas", []] }
      },
      pipeline: [
        {
          $match: {
            $expr: {
              $in: ["$publicacion_id", "$$publicaciones"]
            }
          }
        }
      ],
      as: "_reacciones"
    }
  },
  {
    $lookup: {
      from: "comentarios",
      let: {
        publicaciones: { $ifNull: ["$publicaciones_asociadas", []] }
      },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $in: ["$publicacion_id", "$$publicaciones"] },
                {
                  $ne: [
                    { $trim: { input: { $ifNull: ["$comentario", ""] } } },
                    ""
                  ]
                }
              ]
            }
          }
        }
      ],
      as: "_comentarios"
    }
  },
  {
    $set: {
      reacciones_logradas: { $size: "$_reacciones" },
      comentarios_logrados: { $size: "$_comentarios" },
      meta_reacciones: "$metricas_objetivo.reacciones",
      meta_comentarios: "$metricas_objetivo.comentarios"
    }
  },
  {
    $set: {
      cumplimiento_reacciones: {
        $cond: [
          { $gt: ["$meta_reacciones", 0] },
          {
            $round: [
              {
                $multiply: [
                  { $divide: ["$reacciones_logradas", "$meta_reacciones"] },
                  100
                ]
              },
              1
            ]
          },
          0
        ]
      },
      cumplimiento_comentarios: {
        $cond: [
          { $gt: ["$meta_comentarios", 0] },
          {
            $round: [
              {
                $multiply: [
                  { $divide: ["$comentarios_logrados", "$meta_comentarios"] },
                  100
                ]
              },
              1
            ]
          },
          0
        ]
      }
    }
  },
  {
    $set: {
      estado: {
        $cond: [
          {
            $and: [
              { $gte: ["$cumplimiento_reacciones", 100] },
              { $gte: ["$cumplimiento_comentarios", 100] }
            ]
          },
          "Cumplida",
          {
            $cond: [
              {
                $or: [
                  { $gte: ["$cumplimiento_reacciones", 100] },
                  { $gte: ["$cumplimiento_comentarios", 100] }
                ]
              },
              "Parcial",
              "No cumplida"
            ]
          }
        ]
      }
    }
  },
  {
    $project: {
      _id: 1,
      nombre: 1,
      reacciones_logradas: 1,
      comentarios_logrados: 1,
      meta_reacciones: 1,
      meta_comentarios: 1,
      cumplimiento_reacciones: 1,
      cumplimiento_comentarios: 1,
      estado: 1
    }
  }
]);
