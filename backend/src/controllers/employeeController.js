import * as employeeService from '../services/employeeService.js';

export async function listEmployees(req, res) {
  res.json(await employeeService.listEmployees(req.query));
}

export async function createEmployee(req, res) {
  const employee = await employeeService.createEmployee(req.body || {});
  res.status(201).json({ message: 'Employee added successfully.', employee });
}

export async function updateEmployee(req, res) {
  const employee = await employeeService.updateEmployee(req.params.id, req.body || {});
  res.json({ message: 'Employee updated successfully.', employee });
}
