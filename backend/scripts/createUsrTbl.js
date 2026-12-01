require("dotenv").config();

const { db } = require("../src/config");

async function createUsrTbl() {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS activities (
        id INT AUTO_INCREMENT PRIMARY KEY,
        organizer_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT NULL,
        goal TEXT NOT NULL,
        location VARCHAR(255) NOT NULL,
        latitude DECIMAL(10, 7) NOT NULL,
        longitude DECIMAL(10, 7) NOT NULL,
        scheduled_at DATETIME NULL,
        status ENUM('pending', 'scheduled', 'completed') NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_activities_organizer
          FOREIGN KEY (organizer_id) REFERENCES users(id)
          ON DELETE CASCADE
      )
    `);

    await db.execute(`CREATE TABLE IF NOT EXISTS activity_invitations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      activity_id INT NOT NULL,
      invitee_id INT NOT NULL,
      status ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
      UNIQUE KEY unique_invitation (activity_id, invitee_id),
      FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
      FOREIGN KEY (invitee_id) REFERENCES users(id) ON DELETE CASCADE
    )`);
    console.log("Users, activities and invitations tables ready");

  } catch (err) {

    console.error("Failed to create users table:", err);
    process.exitCode = 1;
  } finally {
    
    await db.end();
  }
}

createUsrTbl();