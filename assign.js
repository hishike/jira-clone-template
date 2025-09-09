const axios = require("axios");

// Jira setup
const JIRA_URL = "Jira Link";
const API_TOKEN = ""; //
const EMAIL = ""; //
const TEMPLATE_PROJECT_KEY = "";
const NEW_PROJECT_KEY = "";
const headers = {
  Authorization: `Basic ${Buffer.from(`${EMAIL}:${API_TOKEN}`).toString("base64")}`,
  "Content-Type": "application/json",
};

// Store issue mapping (antigas → novas)
let epicMap = {};
let taskMap = {};

// Search issues from original template
async function getOriginalIssues() {
  console.log("Searching issues");

  let allIssues = [];
  let startAt = 0;
  let isLast = false;

  while (!isLast) {
    const response = await axios.get(`${JIRA_URL}/rest/api/3/search`, {
      headers,
      params: {
        jql: `project=${TEMPLATE_PROJECT_KEY}`,
        startAt,
        maxResults: 100,
        fields: "summary,issuetype,parent,customfield_10014",
      },
    });

    allIssues = [...allIssues, ...response.data.issues];
    startAt += response.data.issues.length;
    isLast = response.data.issues.length < 100;
  }

  console.log(`Found ${allIssues.length} issues`);
  return allIssues;
}

async function getNewIssues() {
  console.log("Searching issues on new project");

  let allIssues = [];
  let startAt = 0;
  let isLast = false;

  while (!isLast) {
    const response = await axios.get(`${JIRA_URL}/rest/api/3/search`, {
      headers,
      params: {
        jql: `project=${NEW_PROJECT_KEY}`,
        startAt,
        maxResults: 100,
        fields: "summary,issuetype",
      },
    });

    allIssues = [...allIssues, ...response.data.issues];
    startAt += response.data.issues.length;
    isLast = response.data.issues.length < 100;
  }

  console.log(`Found ${allIssues.length} issues on new project.`);
  return allIssues;
}

// Mapping old ids to new ones
function mapIssues(originalIssues, newIssues) {
  console.log("Mapping issues");

  const originalMap = {};
  const newMap = {};

  // Mapping issues by title
  for (const issue of originalIssues) {
    originalMap[issue.fields.summary] = issue;
  }

  // Mapping issues by title
  for (const issue of newIssues) {
    newMap[issue.fields.summary] = issue;
  }

  // Epic and tasks mapping
  for (const summary in originalMap) {
    if (newMap[summary]) {
      const originalIssue = originalMap[summary];
      const newIssue = newMap[summary];

      if (originalIssue.fields.issuetype.name === "Epic") {
        epicMap[originalIssue.id] = newIssue.id;
      } else {
        taskMap[originalIssue.id] = newIssue.id;
      }
    }
  }

  console.log("Success");
}

// Assign tasks to epics
async function assignTasksToEpics(originalIssues) {
  console.log("Assigning tasks to epics");

  let failedAssignments = [];

  for (const issue of originalIssues) {
    const originalTaskId = issue.id;
    const originalEpicId = issue.fields.parent?.id || issue.fields["customfield_10014"];

    // Verifying if the issue has an epic on the template project
    if (originalEpicId && taskMap[originalTaskId] && epicMap[originalEpicId]) {
      const newTaskId = taskMap[originalTaskId];
      const newEpicId = epicMap[originalEpicId];

      try {
        await axios.put(`${JIRA_URL}/rest/api/3/issue/${newTaskId}`, {
          fields: {
            parent: { id: newEpicId },
          },
        }, { headers });

        console.log(`Task ${issue.fields.summary} assigned to epic`);
      } catch (error) {
        failedAssignments.push(issue.fields.summary);
        console.error(`Assign error: ${issue.fields.summary}`);
        console.error("Jira API error:", JSON.stringify(error.response?.data || error.message, null, 2));
      }
    }
  }

  if (failedAssignments.length > 0) {
    console.log("\n Following assignments failed:");
    failedAssignments.forEach(issue => console.log(`   - ${issue}`));
  } else {
    console.log("\n Everything was assigned");
  }
}

// Run flow
async function assignIssues() {
  console.log("Starting task assignment");

  const originalIssues = await getOriginalIssues();
  const newIssues = await getNewIssues();

  mapIssues(originalIssues, newIssues);
  await assignTasksToEpics(originalIssues);

  console.log("All done");
}

assignIssues();
