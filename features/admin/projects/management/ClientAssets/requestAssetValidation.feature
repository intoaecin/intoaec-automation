@project @clientAssets @negative @validation
Feature: Request asset validation

  Background:
    Given I am logged in
    When I navigate to the project Client Assets module

  Scenario: Cannot proceed without selecting an asset
    When I try to request an asset without selecting any asset
    Then the request without selection should be blocked

  Scenario: Cannot submit selected assets with zero quantity
    When I try to submit an asset request with invalid quantity
    Then the invalid quantity request should be blocked
