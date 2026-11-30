require("dotenv").config({
  path: require("node:path").resolve(__dirname, "../../.env"),
});

const { randomUUID } = require("node:crypto");
const app = require("../src/app");
const { db } = require("../src/config");

const runId = randomUUID();
const password = `WeatherWindow-Integration-${randomUUID()}!`;
const startedAt = new Date();
const activityName = `WeatherWindow integration ${runId}`;
const activityLocation = `Integration test ${runId}`;
const accounts = {
  organizer: {
    name: `WW Test Organizer ${runId.slice(0, 12)}`,
    email: `ww-it-organizer-${runId}@example.invalid`,
    id: null,
    token: null,
  },
  participant: {
    name: `WW Test Participant ${runId.slice(0, 12)}`,
    email: `ww-it-participant-${runId}@example.invalid`,
    id: null,
    token: null,
  },
};

const results = [];
let accountsReservedForCleanup = false;
let activityId = null;
let invitationId = null;
let friendshipId = null;
let votingOptions = [];
let server = null;
let baseUrl = null;

function verify(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function safeError(error) {
  if (error && typeof error.code === "string") {
    return error.code;
  }

  return error instanceof Error ? error.message : "Unexpected failure";
}

async function runStep(name, callback) {
  try {
    await callback();
    results.push({ name, status: "PASS" });
    console.log(`[PASS] ${name}`);
    return true;
  } catch (error) {
    results.push({ name, status: "FAIL", reason: safeError(error) });
    console.error(`[FAIL] ${name}: ${safeError(error)}`);
    return false;
  }
}

async function request(method, route, token, body) {
  verify(baseUrl, "Express app is unavailable");

  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  return { status: response.status, payload };
}

function verifyStatus(response, expectedStatus) {
  verify(
    response.status === expectedStatus,
    `Expected HTTP ${expectedStatus}, received HTTP ${response.status}`
  );
  verify(response.payload !== null, "Endpoint returned invalid JSON");
  return response.payload;
}

function requireValue(value, label) {
  verify(value !== null && value !== undefined, `${label} is unavailable`);
  return value;
}

async function startHttpServer() {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });

  const address = server.address();
  verify(address && typeof address === "object", "HTTP listener failed to start");
  baseUrl = `http://127.0.0.1:${address.port}`;
}

async function reserveUniqueAccounts() {
  for (const account of Object.values(accounts)) {
    const [existing] = await db.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [account.email]
    );
    verify(existing.length === 0, "Generated test email already exists");
  }

  accountsReservedForCleanup = true;
}

async function cleanupTestData() {
  if (!accountsReservedForCleanup) {
    return;
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [users] = await connection.execute(
      `
        SELECT id, email
        FROM users
        WHERE (email = ? AND name = ?)
           OR (email = ? AND name = ?)
      `,
      [
        accounts.organizer.email,
        accounts.organizer.name,
        accounts.participant.email,
        accounts.participant.name,
      ]
    );
    const organizer = users.find((user) => user.email === accounts.organizer.email);
    const participant = users.find((user) => user.email === accounts.participant.email);
    const organizerId = organizer ? organizer.id : accounts.organizer.id;
    const participantId = participant ? participant.id : accounts.participant.id;
    const testUserIds = [organizerId, participantId].filter(
      (id) => id !== null && id !== undefined
    );

    let activityIds = [];
    if (organizerId !== null && organizerId !== undefined) {
      const [activities] = await connection.execute(
        `
          SELECT id
          FROM activities
          WHERE organizer_id = ? AND name = ? AND location = ?
        `,
        [organizerId, activityName, activityLocation]
      );
      activityIds = activities.map((activity) => activity.id);
    }

    for (const testActivityId of activityIds) {
      await connection.execute(
        "DELETE FROM activity_time_votes WHERE activity_id = ?",
        [testActivityId]
      );
      await connection.execute(
        "DELETE FROM activity_time_options WHERE activity_id = ?",
        [testActivityId]
      );
      if (participantId !== null && participantId !== undefined) {
        await connection.execute(
          "DELETE FROM activity_participants WHERE activity_id = ? AND user_id = ?",
          [testActivityId, participantId]
        );
      }
      await connection.execute(
        "DELETE FROM activities WHERE id = ? AND organizer_id = ?",
        [testActivityId, organizerId]
      );
    }

    if (testUserIds.length === 2) {
      await connection.execute(
        `
          DELETE FROM friendships
          WHERE (requester_id = ? AND receiver_id = ?)
             OR (requester_id = ? AND receiver_id = ?)
        `,
        [testUserIds[0], testUserIds[1], testUserIds[1], testUserIds[0]]
      );
    }

    for (const user of users) {
      await connection.execute(
        "DELETE FROM users WHERE id = ? AND email = ?",
        [user.id, user.email]
      );
    }

    await connection.commit();

    const [remaining] = await db.execute(
      "SELECT id FROM users WHERE email IN (?, ?)",
      [accounts.organizer.email, accounts.participant.email]
    );
    verify(remaining.length === 0, "Temporary test accounts remain in the database");
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function main() {
  try {
    await runStep("Live RDS connectivity", async () => {
      const [rows] = await db.execute("SELECT 1 AS ok");
      verify(rows[0] && Number(rows[0].ok) === 1, "SELECT 1 did not succeed");
    });

    await runStep("Start actual Express application", startHttpServer);

    await runStep("Register and log in both temporary accounts", async () => {
      await reserveUniqueAccounts();

      for (const account of Object.values(accounts)) {
        const registration = await request(
          "POST",
          "/api/auth/register",
          null,
          {
            name: account.name,
            email: account.email,
            password,
          }
        );
        const registrationBody = verifyStatus(registration, 201);
        verify(
          registrationBody.user &&
            Number.isSafeInteger(Number(registrationBody.user.id)),
          "Registration response did not contain a user ID"
        );
        account.id = Number(registrationBody.user.id);

        const login = await request("POST", "/api/auth/login", null, {
          email: account.email,
          password,
        });
        const loginBody = verifyStatus(login, 200);
        verify(
          typeof loginBody.token === "string" && loginBody.token.length > 0,
          "Login response did not contain a JWT"
        );
        account.token = loginBody.token;
        verify(
          Number(loginBody.user.id) === account.id,
          "Login returned a different account"
        );
      }
    });

    await runStep("Verify JWT authentication for both accounts", async () => {
      for (const account of Object.values(accounts)) {
        const response = await request("GET", "/api/auth/me", account.token);
        const body = verifyStatus(response, 200);
        verify(
          Number(body.user.id) === account.id,
          "Authenticated identity did not match the account"
        );
        verify(
          !Object.prototype.hasOwnProperty.call(body.user, "password_hash"),
          "Profile response exposed a password hash"
        );
      }
    });

    await runStep("Search for the other user", async () => {
      const response = await request(
        "GET",
        `/api/friends/search?q=${encodeURIComponent(accounts.participant.email)}`,
        accounts.organizer.token
      );
      const body = verifyStatus(response, 200);
      verify(
        Array.isArray(body.users) &&
          body.users.some((user) => Number(user.id) === accounts.participant.id),
        "Search did not return the other test user"
      );
      verify(
        body.users.every((user) => !Object.prototype.hasOwnProperty.call(user, "password_hash")),
        "Search response exposed a password hash"
      );
    });

    await runStep("Send a friend request", async () => {
      const response = await request(
        "POST",
        "/api/friends/request",
        accounts.organizer.token,
        { receiver_id: accounts.participant.id }
      );
      const body = verifyStatus(response, 201);
      verify(body.request, "Friend request was missing from the response");
      friendshipId = Number(body.request.id);
    });

    await runStep("Accept the friend request", async () => {
      const requestId = requireValue(friendshipId, "Friend request ID");
      const response = await request(
        "PATCH",
        `/api/friends/requests/${requestId}`,
        accounts.participant.token,
        { status: "accepted" }
      );
      const body = verifyStatus(response, 200);
      verify(
        body.request && body.request.status === "accepted",
        "Friend request response did not return accepted status"
      );
    });

    await runStep("Verify friendship is mutual", async () => {
      for (const [viewer, expectedFriend] of [
        [accounts.organizer, accounts.participant],
        [accounts.participant, accounts.organizer],
      ]) {
        const response = await request("GET", "/api/friends", viewer.token);
        const body = verifyStatus(response, 200);
        verify(
          Array.isArray(body.friends) &&
            body.friends.some((friend) => Number(friend.id) === expectedFriend.id),
          "Accepted friend was not visible to both users"
        );
      }
    });

    await runStep("Create an activity with JWT-derived organizer", async () => {
      const response = await request(
        "POST",
        "/api/activities",
        accounts.organizer.token,
        {
          organizer_id: accounts.participant.id,
          name: activityName,
          description: "Temporary live integration-test activity",
          goal: "Verify WeatherWindow backend workflow",
          location: activityLocation,
          latitude: 29.6516,
          longitude: -82.3248,
        }
      );
      const body = verifyStatus(response, 201);
      verify(body.activity, "Activity was missing from the response");
      activityId = Number(body.activity.id);
      verify(
        Number(body.activity.organizer_id) === accounts.organizer.id,
        "Activity organizer was not taken from the authenticated JWT"
      );
    });

    await runStep("Retrieve live NOAA hourly forecast", async () => {
      const query = new URLSearchParams({ lat: "29.6516", lon: "-82.3248" });
      const response = await request("GET", `/api/weather/forecast?${query}`);
      const body = verifyStatus(response, 200);
      verify(
        Array.isArray(body.periods) && body.periods.length > 0,
        "NOAA returned no hourly periods"
      );
      verify(
        body.periods.every(
          (period) =>
            typeof period.startTime === "string" &&
            typeof period.shortForecast === "string"
        ),
        "Hourly forecast periods are missing expected fields"
      );
    });

    await runStep("Retrieve weather-based time suggestions", async () => {
      const query = new URLSearchParams({ lat: "29.6516", lon: "-82.3248" });
      const response = await request("GET", `/api/weather/suggestions?${query}`);
      const body = verifyStatus(response, 200);
      verify(
        Array.isArray(body.suggestions) &&
          body.suggestions.length > 0 &&
          body.suggestions.length <= 3,
        "Weather suggestions must contain one to three options"
      );
      verify(
        body.suggestions.every(
          (suggestion) =>
            typeof suggestion.startTime === "string" &&
            Number.isFinite(suggestion.weatherScore) &&
            typeof suggestion.reason === "string"
        ),
        "Weather suggestion is missing expected fields"
      );
    });

    await runStep("Invite the accepted friend to the activity", async () => {
      const id = requireValue(activityId, "Activity ID");
      const response = await request(
        "POST",
        `/api/activities/${id}/invite`,
        accounts.organizer.token,
        { user_id: accounts.participant.id }
      );
      const body = verifyStatus(response, 201);
      verify(body.invitation, "Invitation was missing from the response");
      invitationId = Number(body.invitation.id);
    });

    await runStep("Accept activity invitation", async () => {
      const response = await request(
        "GET",
        "/api/activities/invitations",
        accounts.participant.token
      );
      const body = verifyStatus(response, 200);
      verify(
        Array.isArray(body.invitations) &&
          body.invitations.some(
            (invitation) =>
              Number(invitation.id) === invitationId &&
              Number(invitation.activity.id) === activityId
          ),
        "Pending invitation was not returned to the invited user"
      );

      const accept = await request(
        "PATCH",
        `/api/activities/invitations/${invitationId}`,
        accounts.participant.token,
        { status: "accepted" }
      );
      const acceptBody = verifyStatus(accept, 200);
      verify(
        acceptBody.invitation && acceptBody.invitation.status === "accepted",
        "Invitation response did not return accepted status"
      );
    });

    await runStep("Verify organizer and participant permissions", async () => {
      const id = requireValue(activityId, "Activity ID");
      const organizerActivity = verifyStatus(
        await request("GET", `/api/activities/${id}`, accounts.organizer.token),
        200
      );
      const participantActivity = verifyStatus(
        await request("GET", `/api/activities/${id}`, accounts.participant.token),
        200
      );
      verify(
        organizerActivity.activity.role === "organizer",
        "Organizer role was not returned"
      );
      verify(
        participantActivity.activity.role === "participant",
        "Participant role was not returned"
      );

      for (const account of [accounts.organizer, accounts.participant]) {
        const participants = verifyStatus(
          await request(
            "GET",
            `/api/activities/${id}/participants`,
            account.token
          ),
          200
        );
        verify(
          Array.isArray(participants.participants) &&
            participants.participants.some(
              (person) => Number(person.user_id) === accounts.participant.id
            ),
          "Authorized participant list omitted the accepted participant"
        );
      }
    });

    await runStep("Publish three voting options", async () => {
      const id = requireValue(activityId, "Activity ID");
      const options = [48, 49, 50].map((hours) =>
        new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
      );
      const response = await request(
        "POST",
        `/api/activities/${id}/voting-options`,
        accounts.organizer.token,
        { options }
      );
      const body = verifyStatus(response, 201);
      verify(
        Array.isArray(body.options) && body.options.length === 3,
        "Exactly three voting options were not returned"
      );
      votingOptions = body.options;
    });

    await runStep("Cast votes and change a participant vote", async () => {
      const id = requireValue(activityId, "Activity ID");
      verify(votingOptions.length === 3, "Voting options are unavailable");

      const organizerVote = verifyStatus(
        await request(
          "POST",
          `/api/activities/${id}/votes`,
          accounts.organizer.token,
          { option_id: votingOptions[0].id }
        ),
        200
      );
      verify(
        Number(organizerVote.vote.option_id) === Number(votingOptions[0].id),
        "Organizer vote selected the wrong option"
      );

      await request(
        "POST",
        `/api/activities/${id}/votes`,
        accounts.participant.token,
        { option_id: votingOptions[1].id }
      ).then((response) => verifyStatus(response, 200));

      const changedVote = verifyStatus(
        await request(
          "POST",
          `/api/activities/${id}/votes`,
          accounts.participant.token,
          { option_id: votingOptions[2].id }
        ),
        200
      );
      verify(
        Number(changedVote.vote.option_id) === Number(votingOptions[2].id),
        "Participant vote could not be changed"
      );
    });

    await runStep("Retrieve vote counts and current user votes", async () => {
      const id = requireValue(activityId, "Activity ID");
      const organizerResults = verifyStatus(
        await request(
          "GET",
          `/api/activities/${id}/voting-options`,
          accounts.organizer.token
        ),
        200
      );
      const participantResults = verifyStatus(
        await request(
          "GET",
          `/api/activities/${id}/voting-options`,
          accounts.participant.token
        ),
        200
      );
      verify(
        organizerResults.options.map((option) => Number(option.vote_count)).join(",") ===
          "1,0,1",
        "Vote counts did not reflect the organizer vote and changed participant vote"
      );
      verify(
        Number(organizerResults.current_vote.option_id) ===
          Number(votingOptions[0].id) &&
          Number(participantResults.current_vote.option_id) ===
            Number(votingOptions[2].id),
        "Current votes were not returned per authenticated user"
      );
    });

    await runStep("Finalize the activity time as organizer", async () => {
      const id = requireValue(activityId, "Activity ID");
      const response = await request(
        "PATCH",
        `/api/activities/${id}/voting/finalize`,
        accounts.organizer.token,
        { option_id: votingOptions[2].id }
      );
      const body = verifyStatus(response, 200);
      verify(
        body.activity.status === "scheduled" &&
          body.activity.scheduled_at !== null,
        "Finalization did not schedule the activity"
      );
      verify(
        Number(body.selected_option.id) === Number(votingOptions[2].id),
        "Finalized option did not match the organizer selection"
      );
    });

    await runStep("Verify voting is closed after finalization", async () => {
      const id = requireValue(activityId, "Activity ID");
      for (const account of [accounts.organizer, accounts.participant]) {
        const vote = await request(
          "POST",
          `/api/activities/${id}/votes`,
          account.token,
          { option_id: votingOptions[0].id }
        );
        verifyStatus(vote, 409);
      }

      const resultsBody = verifyStatus(
        await request(
          "GET",
          `/api/activities/${id}/voting-options`,
          accounts.organizer.token
        ),
        200
      );
      verify(resultsBody.finalized === true, "Finalized state was not returned");
    });

    await runStep("Record participant and organizer completion", async () => {
      const id = requireValue(activityId, "Activity ID");
      const participantCompletion = verifyStatus(
        await request(
          "PATCH",
          `/api/activities/${id}/complete`,
          accounts.participant.token
        ),
        200
      );
      verify(
        participantCompletion.completion.role === "participant" &&
          participantCompletion.completion.completed_at,
        "Participant completion was not recorded"
      );

      const organizerCompletion = verifyStatus(
        await request(
          "PATCH",
          `/api/activities/${id}/complete`,
          accounts.organizer.token
        ),
        200
      );
      verify(
        organizerCompletion.completion.role === "organizer" &&
          organizerCompletion.completion.status === "completed",
        "Organizer completion was not recorded"
      );
    });

    await runStep("Verify friends' progress and participant completion record", async () => {
      const id = requireValue(activityId, "Activity ID");
      const friendActivities = verifyStatus(
        await request(
          "GET",
          `/api/friends/${accounts.participant.id}/activities`,
          accounts.organizer.token
        ),
        200
      );
      const sharedActivity = friendActivities.activities.find(
        (activity) => Number(activity.id) === id
      );
      verify(
        sharedActivity &&
          sharedActivity.role === "participant" &&
          sharedActivity.participant_status === "accepted" &&
          sharedActivity.participant_completed_at,
        "Friend activity response did not show participant progress"
      );

      const roster = verifyStatus(
        await request(
          "GET",
          `/api/activities/${id}/participants`,
          accounts.organizer.token
        ),
        200
      );
      const participantRecord = roster.participants.find(
        (person) => Number(person.user_id) === accounts.participant.id
      );
      verify(
        participantRecord &&
          participantRecord.status === "accepted" &&
          participantRecord.completed_at,
        "Participant completion timestamp was missing from the roster"
      );
    });

    await runStep("Verify unauthorized operations are rejected", async () => {
      const id = requireValue(activityId, "Activity ID");
      verifyStatus(await request("GET", "/api/activities", null), 401);
      verifyStatus(
        await request("GET", "/api/activities", "invalid.integration.token"),
        403
      );

      const selfRequest = await request(
        "POST",
        "/api/friends/request",
        accounts.organizer.token,
        { receiver_id: accounts.organizer.id }
      );
      verifyStatus(selfRequest, 400);

      const participantInvite = await request(
        "POST",
        `/api/activities/${id}/invite`,
        accounts.participant.token,
        { user_id: accounts.organizer.id }
      );
      verifyStatus(participantInvite, 403);

      const participantSchedule = await request(
        "PATCH",
        `/api/activities/${id}/schedule`,
        accounts.participant.token,
        { scheduled_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }
      );
      verifyStatus(participantSchedule, 403);
    });

    await runStep("Verify persisted records directly in RDS", async () => {
      const organizer = requireValue(accounts.organizer.id, "Organizer ID");
      const participant = requireValue(accounts.participant.id, "Participant ID");
      const id = requireValue(activityId, "Activity ID");
      const requestId = requireValue(friendshipId, "Friendship ID");

      const [users] = await db.execute(
        "SELECT id, email FROM users WHERE (id = ? AND email = ?) OR (id = ? AND email = ?)",
        [
          organizer,
          accounts.organizer.email,
          participant,
          accounts.participant.email,
        ]
      );
      verify(users.length === 2, "Both test accounts were not persisted");

      const [friendships] = await db.execute(
        `
          SELECT status
          FROM friendships
          WHERE id = ? AND requester_id = ? AND receiver_id = ?
        `,
        [requestId, organizer, participant]
      );
      verify(
        friendships.length === 1 && friendships[0].status === "accepted",
        "Accepted friendship was not persisted"
      );

      const [activities] = await db.execute(
        `
          SELECT status, scheduled_at
          FROM activities
          WHERE id = ? AND organizer_id = ? AND name = ?
        `,
        [id, organizer, activityName]
      );
      verify(
        activities.length === 1 &&
          activities[0].status === "completed" &&
          activities[0].scheduled_at !== null,
        "Completed and scheduled activity was not persisted"
      );

      const [participants] = await db.execute(
        `
          SELECT status, completed_at
          FROM activity_participants
          WHERE activity_id = ? AND user_id = ?
        `,
        [id, participant]
      );
      verify(
        participants.length === 1 &&
          participants[0].status === "accepted" &&
          participants[0].completed_at !== null,
        "Participant status or completion was not persisted"
      );

      const [options] = await db.execute(
        `
          SELECT COUNT(*) AS option_count,
                 SUM(finalized_activity_id IS NOT NULL) AS finalized_count
          FROM activity_time_options
          WHERE activity_id = ?
        `,
        [id]
      );
      verify(
        Number(options[0].option_count) === 3 &&
          Number(options[0].finalized_count) === 1,
        "Voting options or finalized selection were not persisted"
      );

      const [votes] = await db.execute(
        "SELECT COUNT(*) AS vote_count FROM activity_time_votes WHERE activity_id = ?",
        [id]
      );
      verify(Number(votes[0].vote_count) === 2, "Votes were not persisted");
    });
  } finally {
    await runStep("Clean up only test-created records", cleanupTestData);

    if (server) {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(resolve));
    }

    await db.end();
  }

  const failures = results.filter((result) => result.status === "FAIL");
  const passes = results.length - failures.length;
  console.log(`\nIntegration test summary: ${passes} passed, ${failures.length} failed`);
  for (const failure of failures) {
    console.error(`[FAIL] ${failure.name}: ${failure.reason}`);
  }

  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Integration test runner failed: ${safeError(error)}`);
  process.exitCode = 1;
});
