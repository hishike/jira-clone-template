// clone-jira.js: NEW_PROJECT_KEY e NEW_PROJECT_NAME
// assign.js: NEW_PROJECT_KEY

const axios = require("axios");

// Jira configs
const JIRA_URL = "https://JIRA-URL.net";
const API_TOKEN = "Insert it here"; //
const EMAIL = "Your JIRA email here"; //
const TEMPLATE_PROJECT_KEY = "Insert here"; // 
const NEW_PROJECT_KEY = "New project key here"; // Nova Key do projeto clonado
const NEW_PROJECT_NAME = "New project name here"; // Nome do novo projeto

// Auth
const headers = {
  Authorization: `Basic ${Buffer.from(`${EMAIL}:${API_TOKEN}`).toString("base64")}`,
  "Content-Type": "application/json",
};

// Create new project
async function createProject() {
  try {
    await axios.post(
      `${JIRA_URL}/rest/api/3/project`,
      {
        assigneeType: "UNASSIGNED",
        avatarId: 10200,
        categoryId: 10011,
        key: NEW_PROJECT_KEY,
        name: NEW_PROJECT_NAME,
        projectTypeKey: "software",
        description: "Clonagem de Template Jira Project",
        projectTemplateKey: "com.pyxis.greenhopper.jira:gh-simplified-kanban-classic",
        leadAccountId: "" //the leadAccountId is an UID that links an admin/owner to the project 
      },
      { headers }
    );
    console.log("Success");
  } catch (error) {
    console.error("Error:", error.response?.data || error.message);
    throw error;
  }
}

// Clone Epic
async function copyEpics() {
  try {
    console.log("Searching Epic");
    const response = await axios.get(
      `${JIRA_URL}/rest/api/3/search?jql=project=${TEMPLATE_PROJECT_KEY} AND issuetype=Epic ORDER BY created ASC`,
      { headers }
    );

    const epics = response.data.issues;

    for (const epic of epics) {
      await axios.post(
        `${JIRA_URL}/rest/api/3/issue`,
        {
          fields: {
            project: { key: NEW_PROJECT_KEY },
            summary: epic.fields.summary,
            description: epic.fields.description || null,
            issuetype: { id: epic.fields.issuetype.id },
          },
        },
        { headers }
      );

      console.log(`Epic cloned: ${epic.fields.summary}`);
    }
    console.log("All Epics were created!");
  } catch (error) {
    console.error("Error:", error.response?.data || error.message);
  }
}

// Task clone
async function copyTasks() {
  try {
    console.log("Searching Tasks");
    const response = await axios.get(
      `${JIRA_URL}/rest/api/3/search?jql=project=${TEMPLATE_PROJECT_KEY} AND issuetype=Task ORDER BY created ASC`,
      { headers }
    );

    const tasks = response.data.issues;
    let taskMap = {};

    for (const task of tasks) {
      let taskData = {
        fields: {
          project: { key: NEW_PROJECT_KEY },
          summary: task.fields.summary,
          issuetype: { id: task.fields.issuetype.id },
          labels: Array.isArray(task.fields.labels) ? task.fields.labels.filter(label => typeof label === "string") : [],
          description: task.fields.description || null,
        },
      };

      try {
        const response = await axios.post(
          `${JIRA_URL}/rest/api/3/issue`,
          taskData,
          { headers }
        );

        console.log(`Tasks cloned successfully: ${task.fields.summary} (Nova: ${response.data.key})`);
        taskMap[task.id] = response.data.key;
      } catch (issueError) {
        console.error(`Error cloning tasks: ${task.fields.summary}`);
        console.error("Jira API Error:", JSON.stringify(issueError.response?.data || issueError.message, null, 2));
      }
    }

    console.log("\n**All tasks cloned**");

    // Clone subtasks
    await copySubtasks(taskMap);
  } catch (error) {
    console.error("Error copying subtasks:", error.response?.data || error.message);
  }
}

// Search and clone substasks
async function copySubtasks(taskMap) {
  try {
    console.log("Searching subtasks");

    let startAt = 0;
    let maxResults = 50;
    let allSubtasks = [];

    // Get all subtasks
    while (true) {
      const response = await axios.get(
        `${JIRA_URL}/rest/api/3/search?jql=project=${TEMPLATE_PROJECT_KEY} AND issuetype=Sub-task ORDER BY created ASC&startAt=${startAt}&maxResults=${maxResults}`,
        { headers }
      );

      allSubtasks = allSubtasks.concat(response.data.issues);

      if (response.data.issues.length < maxResults) {
        break;
      }

      startAt += maxResults;
    }

    console.log(`Subtasks found: ${allSubtasks.length}`);

    for (const subtask of allSubtasks) {
      const parentTaskId = subtask.fields.parent.id;

      if (!taskMap[parentTaskId]) {
        console.warn(`Subtask ignorada: ${subtask.fields.summary} (Tarefa pai não clonada)`);
        continue;
      }

      let subtaskData = {
        fields: {
          project: { key: NEW_PROJECT_KEY },
          summary: subtask.fields.summary,
          issuetype: { id: subtask.fields.issuetype.id },
          parent: { key: taskMap[parentTaskId] },
          description: subtask.fields.description || null,
        },
      };

      try {
        const response = await axios.post(
          `${JIRA_URL}/rest/api/3/issue`,
          subtaskData,
          { headers }
        );

        console.log(`Subtask cloned: ${subtask.fields.summary} (Nova: ${response.data.key})`);
      } catch (issueError) {
        console.error(`Error cloning subtasks: ${subtask.fields.summary}`);
        console.error("Jira API error:", JSON.stringify(issueError.response?.data || issueError.message, null, 2));
      }
    }

    console.log("\n**All Substasks were cloned!**");
  } catch (error) {
    console.error("Subtasks copy error:", error.response?.data || error.message);
  }
}

// Execute whole flow
async function cloneProject() {
  console.log("Starting");
  await createProject();
  await new Promise(resolve => setTimeout(resolve, 5000));
  await copyEpics();
  await copyTasks();
  console.log("\n**Project cloning completed!**");
}

cloneProject();
