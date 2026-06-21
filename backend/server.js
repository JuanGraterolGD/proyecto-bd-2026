const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();
app.use(cors());
app.use(express.json());

function success(data) {
  return {
    status: "success",
    code: 200,
    message: "Solicitud procesada correctamente",
    data
  };
}

function error(observation) {
  return {
    status: "error",
    code: 404,
    message: "Recurso no encontrado",
    data: { observation }
  };
}

app.get("/", (req, res) => {
  res.send("Backend funcionando correctamente");
});

// ========== SERVICIO #3: GET EQUIPMENT ==========
app.get("/work-order-system/get-equipment", async (req, res) => {
  try {
    const idProvision = req.query["id-provision"];
    const idEquipment = req.query["id-equipment"];

    let sql = `
      SELECT e.id_equipment, e.equipment_name,
             p.id_provision, p.provision_name
      FROM equipment e
      JOIN equipment_provision ep ON ep.id_equipment = e.id_equipment
      JOIN provision p ON p.id_provision = ep.id_provision
      WHERE e.is_active = 1
    `;
    const params = [];

    if (idProvision) {
      sql += " AND p.id_provision = ?";
      params.push(idProvision);
    }

    if (idEquipment) {
      sql += " AND e.id_equipment = ?";
      params.push(idEquipment);
    }

    const [rows] = await db.query(sql, params);

    if (rows.length === 0) {
      return res.json(error("No hay equipos vigentes en el sistema"));
    }

    const map = {};
    for (const row of rows) {
      if (!map[row.id_equipment]) {
        map[row.id_equipment] = {
          idEquipment: String(row.id_equipment),
          equipmentName: row.equipment_name,
          provisionList: []
        };
      }
      map[row.id_equipment].provisionList.push({
        idProvision: String(row.id_provision),
        provisionName: row.provision_name
      });
    }

    const equipmentList = Object.values(map);
    res.json(success({ equipmentList }));
  } catch (e) {
    res.json(error("Error interno en el servicio de equipos"));
  }
});

// ====== validaciones Servicio #4 ======
async function validateProvisions(provisionList) {
  if (!Array.isArray(provisionList) || provisionList.length === 0) {
    throw new Error("La lista de prestaciones está vacía");
  }
  const [rows] = await db.query(
    `SELECT id_provision FROM provision WHERE id_provision IN (${provisionList.map(() => "?").join(",")})`,
    provisionList.map(Number)
  );
  if (rows.length !== provisionList.length) {
    throw new Error("Alguna prestación no existe");
  }
}

async function validateServices(serviceList, provisionList) {
  if (!Array.isArray(serviceList) || serviceList.length === 0) {
    throw new Error("La lista de servicios está vacía");
  }
  const [rows] = await db.query(
    `SELECT DISTINCT s.id_service
     FROM service s
     JOIN service_provision sp ON sp.id_service = s.id_service
     WHERE s.id_service IN (${serviceList.map(() => "?").join(",")})
       AND sp.id_provision IN (${provisionList.map(() => "?").join(",")})`,
    [...serviceList.map(Number), ...provisionList.map(Number)]
  );
  if (rows.length !== serviceList.length) {
    throw new Error("Algún servicio no pertenece a las prestaciones indicadas");
  }
}

async function validateEquipment(equipmentList, provisionList) {
  if (!Array.isArray(equipmentList) || equipmentList.length === 0) {
    throw new Error("La lista de equipos está vacía");
  }
  const [rows] = await db.query(
    `SELECT DISTINCT e.id_equipment
     FROM equipment e
     JOIN equipment_provision ep ON ep.id_equipment = e.id_equipment
     WHERE e.id_equipment IN (${equipmentList.map(() => "?").join(",")})
       AND ep.id_provision IN (${provisionList.map(() => "?").join(",")})`,
    [...equipmentList.map(Number), ...provisionList.map(Number)]
  );
  if (rows.length !== equipmentList.length) {
    throw new Error("Algún equipo no pertenece a las prestaciones indicadas");
  }
}

// ========== SERVICIO #4: POST CREATE-OFFER ==========
app.post("/work-order-system/create-offer", async (req, res) => {
  const { offerName, provisionList, serviceList, equipmentList } = req.body;

  try {
    if (!offerName) throw new Error("El nombre de la oferta es obligatorio");

    await validateProvisions(provisionList);
    await validateServices(serviceList, provisionList);
    await validateEquipment(equipmentList, provisionList);

    const [offerResult] = await db.query(
      "INSERT INTO offer (offer_name) VALUES (?)",
      [offerName]
    );
    const idOffer = offerResult.insertId;

    await db.query(
      `INSERT INTO offer_provision (id_offer, id_provision)
       VALUES ${provisionList.map(() => "(?, ?)").join(",")}`,
      provisionList.flatMap(p => [idOffer, Number(p)])
    );

    await db.query(
      `INSERT INTO offer_service (id_offer, id_service)
       VALUES ${serviceList.map(() => "(?, ?)").join(",")}`,
      serviceList.flatMap(s => [idOffer, Number(s)])
    );

    await db.query(
      `INSERT INTO offer_equipment (id_offer, id_equipment)
       VALUES ${equipmentList.map(() => "(?, ?)").join(",")}`,
      equipmentList.flatMap(e => [idOffer, Number(e)])
    );

    res.json({
      status: "success",
      code: 200,
      message: "Solicitud procesada correctamente",
      data: {
        idOffer: String(idOffer),
        offerName
      }
    });
  } catch (e) {
    res.json(error(e.message));
  }
});

app.listen(3000, () => {
  console.log("Backend corriendo en http://localhost:3000");
});
